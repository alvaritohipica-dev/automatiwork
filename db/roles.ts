/**
 * Usuarios de conexión de la aplicación:
 *
 *   automatiwork_app   → DATABASE_URL       (datos de negocio, sin privilegios)
 *   automatiwork_auth  → AUTH_DATABASE_URL  (solo inicio de sesión, esquema auth)
 *
 * Los crea (o les cambia la contraseña) el propietario de la base, y después se
 * comprueba conectándose con ellos que son seguros. Nunca se registran contraseñas.
 */
import { Pool } from "pg";
import postgres from "postgres";
import { normalizePostgresUrl } from "../src/lib/postgres-url.ts";
import { assertSafeAuthConnection } from "../src/server/auth/safety.ts";
import { assertSafeConnection } from "../src/server/db/safety.ts";

export const APP_USER = "automatiwork_app";
export const AUTH_USER = "automatiwork_auth";
/** Solo caracteres que no hay que "escapar" dentro de una dirección. */
export const SAFE_PASSWORD = /^[A-Za-z0-9._~-]{20,100}$/;

async function upsertRole(tx: postgres.TransactionSql, user: string, password: string, inherit: boolean) {
  // La contraseña viaja como parámetro y se coloca con format(%L) dentro de la base.
  await tx`select set_config('aw.nueva_clave', ${password}, true)`;
  const mode = inherit ? "inherit" : "noinherit";
  await tx.unsafe(`
    do $$
    begin
      if exists (select 1 from pg_roles where rolname = '${user}') then
        execute format('alter role %I with login ${mode} password %L', '${user}', current_setting('aw.nueva_clave'));
      else
        execute format('create role %I with login ${mode} password %L', '${user}', current_setting('aw.nueva_clave'));
      end if;
    end
    $$`);
  await tx`select set_config('aw.nueva_clave', '', true)`;
}

/** Crea o actualiza los dos usuarios. `owner` debe ser el propietario de la base. */
export async function ensureAppRoles(owner: postgres.Sql, appPassword: string, authPassword: string): Promise<void> {
  for (const pw of [appPassword, authPassword]) {
    if (!SAFE_PASSWORD.test(pw)) throw new Error("Contraseña de usuario de base no válida.");
  }
  if (appPassword === authPassword) throw new Error("Las dos contraseñas deben ser distintas.");
  await owner.begin(async (tx) => {
    await upsertRole(tx, APP_USER, appPassword, false);
    await tx.unsafe(`grant aw_authenticated to ${APP_USER}`);
    await upsertRole(tx, AUTH_USER, authPassword, true);
    await tx.unsafe(`grant aw_auth_service to ${AUTH_USER}`);
    await tx.unsafe(`
      do $$
      begin
        execute format('alter role %I in database %I set search_path = auth', '${AUTH_USER}', current_database());
      end
      $$`);
  });
}

/** La dirección del propietario, cambiando solo usuario y contraseña. */
export function urlForRole(ownerUrl: string, user: string, password: string): string {
  const u = new URL(ownerUrl);
  u.username = user;
  u.password = password;
  return u.toString();
}

/** Se conecta con cada usuario y comprueba que no tiene más poder del debido. */
export async function verifyAppRoles(ownerUrl: string, appPassword: string, authPassword: string): Promise<void> {
  const app = postgres(normalizePostgresUrl(urlForRole(ownerUrl, APP_USER, appPassword)), {
    max: 1,
    prepare: false,
    onnotice: () => {},
  });
  try {
    await assertSafeConnection(app);
  } finally {
    await app.end({ timeout: 5 });
  }
  const auth = new Pool({ connectionString: normalizePostgresUrl(urlForRole(ownerUrl, AUTH_USER, authPassword)), max: 1 });
  try {
    await assertSafeAuthConnection(auth);
  } finally {
    await auth.end();
  }
}
