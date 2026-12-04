/**
 * Crea (o actualiza la contraseña de) los dos usuarios con los que se conecta
 * la aplicación, y comprueba que son seguros:
 *
 *   automatiwork_app   → DATABASE_URL       (datos de negocio, sin privilegios)
 *   automatiwork_auth  → AUTH_DATABASE_URL  (solo inicio de sesión)
 *
 * Variables: DATABASE_URL_MIGRATIONS (propietario), APP_DB_PASSWORD, AUTH_DB_PASSWORD.
 * No imprime contraseñas ni direcciones.
 */
import { Pool } from "pg";
import postgres from "postgres";
import { normalizePostgresUrl } from "../src/lib/postgres-url.ts";
import { assertSafeAuthConnection } from "../src/server/auth/safety.ts";
import { assertSafeConnection } from "../src/server/db/safety.ts";

const APP_USER = "automatiwork_app";
const AUTH_USER = "automatiwork_auth";
// Solo caracteres que no hay que "escapar" dentro de una dirección.
const SAFE_PASSWORD = /^[A-Za-z0-9._~-]{20,100}$/;

const { DATABASE_URL_MIGRATIONS: ownerUrl, APP_DB_PASSWORD: appPw, AUTH_DB_PASSWORD: authPw } = process.env;

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

if (!ownerUrl) fail("Falta DATABASE_URL_MIGRATIONS (usuario propietario).");
if (!appPw || !authPw) fail("Faltan APP_DB_PASSWORD y/o AUTH_DB_PASSWORD.");
for (const [name, pw] of [["APP_DB_PASSWORD", appPw], ["AUTH_DB_PASSWORD", authPw]] as const) {
  if (!SAFE_PASSWORD.test(pw)) {
    fail(`${name} no vale: entre 20 y 100 caracteres, solo letras, números y los signos - _ . ~`);
  }
}
if (appPw === authPw) fail("APP_DB_PASSWORD y AUTH_DB_PASSWORD deben ser distintas.");

const owner = postgres(normalizePostgresUrl(ownerUrl), { max: 1, onnotice: () => {} });

async function upsertRole(tx: postgres.TransactionSql, user: string, password: string, inherit: boolean) {
  // La contraseña viaja como parámetro y se coloca con format(%L) dentro de la base.
  await tx`select set_config('aw.nueva_clave', ${password}, true)`;
  await tx.unsafe(`
    do $$
    begin
      if exists (select 1 from pg_roles where rolname = '${user}') then
        execute format('alter role %I with login ${inherit ? "inherit" : "noinherit"} password %L', '${user}', current_setting('aw.nueva_clave'));
      else
        execute format('create role %I with login ${inherit ? "inherit" : "noinherit"} password %L', '${user}', current_setting('aw.nueva_clave'));
      end if;
    end
    $$`);
  await tx`select set_config('aw.nueva_clave', '', true)`;
}

function urlFor(user: string, password: string): string {
  const u = new URL(ownerUrl!);
  u.username = user;
  u.password = password;
  return normalizePostgresUrl(u.toString());
}

try {
  await owner.begin(async (tx) => {
    await upsertRole(tx, APP_USER, appPw, false);
    await tx.unsafe(`grant aw_authenticated to ${APP_USER}`);
    await upsertRole(tx, AUTH_USER, authPw, true);
    await tx.unsafe(`grant aw_auth_service to ${AUTH_USER}`);
    await tx.unsafe(`
      do $$
      begin
        execute format('alter role %I in database %I set search_path = auth', '${AUTH_USER}', current_database());
      end
      $$`);
  });
  console.log("Usuarios creados o actualizados.");

  const app = postgres(urlFor(APP_USER, appPw), { max: 1, prepare: false, onnotice: () => {} });
  try {
    await assertSafeConnection(app);
  } finally {
    await app.end({ timeout: 5 });
  }
  const auth = new Pool({ connectionString: urlFor(AUTH_USER, authPw), max: 1 });
  try {
    await assertSafeAuthConnection(auth);
  } finally {
    await auth.end();
  }
  console.log(`Comprobado: ${APP_USER} y ${AUTH_USER} se conectan y son seguros.`);
} catch (error) {
  console.error("No se pudo:", error instanceof Error ? error.message : "error desconocido");
  process.exitCode = 1;
} finally {
  await owner.end({ timeout: 5 });
}
