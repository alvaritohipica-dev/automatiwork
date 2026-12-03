/**
 * Base de datos efímera para pruebas.
 *
 * Crea, sobre un PostgreSQL de pruebas (local o el servicio de CI):
 *   - un rol PROPIETARIO (sin superusuario, como en Neon) que posee la base,
 *   - una base nueva con todas las migraciones aplicadas,
 *   - un rol de APLICACIÓN (NOINHERIT, miembro de aw_authenticated),
 * y lo borra todo al terminar.
 *
 * Variable: TEST_DATABASE_ADMIN_URL (por defecto postgres local con postgres/postgres).
 * NUNCA apuntes esta variable a una base con datos reales.
 */
import { randomBytes } from "node:crypto";
import path from "node:path";
import postgres from "postgres";
import { applyMigrations } from "../../db/migrate";

export type TestDatabase = {
  ownerUrl: string;
  appUrl: string;
  /** Usuario con el que se conecta Better Auth (solo esquema auth). */
  authUrl: string;
  authRole: string;
  adminUrl: string;
  ownerRole: string;
  appRole: string;
  /** Superusuario conectado a la base de pruebas: solo para preparar datos. */
  admin: postgres.Sql;
  cleanup: () => Promise<void>;
};

const DEFAULT_ADMIN_URL = "postgresql://postgres:postgres@localhost:5432/postgres";
export const MIGRATIONS_DIR = path.join(import.meta.dirname, "..", "..", "db", "migrations");

function withCredentials(base: string, user: string, password: string, database: string): string {
  const url = new URL(base);
  url.username = user;
  url.password = password;
  url.pathname = `/${database}`;
  return url.toString();
}

export async function createTestDatabase(): Promise<TestDatabase> {
  const adminBase = process.env.TEST_DATABASE_ADMIN_URL ?? DEFAULT_ADMIN_URL;
  const suffix = randomBytes(5).toString("hex");
  const dbName = `aw_test_${suffix}`;
  const ownerRole = `aw_test_owner_${suffix}`;
  const appRole = `aw_test_app_${suffix}`;
  const ownerPw = randomBytes(12).toString("hex");
  const appPw = randomBytes(12).toString("hex");
  const authRole = `aw_test_auth_${suffix}`;
  const authPw = randomBytes(12).toString("hex");

  const root = postgres(adminBase, { max: 1, onnotice: () => {} });
  await root.unsafe(`create role ${ownerRole} login password '${ownerPw}' createrole nosuperuser nobypassrls`);
  // Los roles de la app son globales del servidor: si ya existen de otra
  // ejecución, el propietario nuevo necesita que se los presten (en Neon los
  // crea el propio propietario y esto no hace falta).
  for (const role of ["aw_authenticated", "aw_definer", "aw_auth_service"]) {
    await root.unsafe(`do $$ begin
      if not exists (select 1 from pg_roles where rolname = '${role}') then
        create role ${role} nologin noinherit nobypassrls;
      end if; end $$`);
    await root.unsafe(`grant ${role} to ${ownerRole} with admin option`);
  }
  await root.unsafe(`create database ${dbName} owner ${ownerRole}`);
  await root.end();

  const ownerUrl = withCredentials(adminBase, ownerRole, ownerPw, dbName);
  await applyMigrations(ownerUrl, MIGRATIONS_DIR);

  const adminDbUrl = (() => {
    const u = new URL(adminBase);
    u.pathname = `/${dbName}`;
    return u.toString();
  })();
  const admin = postgres(adminDbUrl, { max: 2, onnotice: () => {} });
  await admin.unsafe(`create role ${appRole} login password '${appPw}' noinherit nosuperuser nobypassrls`);
  await admin.unsafe(`grant aw_authenticated to ${appRole}`);
  await admin.unsafe(`grant connect on database ${dbName} to ${appRole}`);
  await admin.unsafe(`create role ${authRole} login password '${authPw}' inherit nosuperuser nobypassrls`);
  await admin.unsafe(`grant aw_auth_service to ${authRole}`);
  await admin.unsafe(`grant connect on database ${dbName} to ${authRole}`);
  await admin.unsafe(`alter role ${authRole} in database ${dbName} set search_path = auth`);

  const cleanup = async () => {
    await admin.end({ timeout: 5 });
    const r = postgres(adminBase, { max: 1, onnotice: () => {} });
    try {
      await r.unsafe(`drop database if exists ${dbName} with (force)`);
      await r.unsafe(`drop role if exists ${appRole}`);
      await r.unsafe(`drop role if exists ${authRole}`);
      await r.unsafe(`drop role if exists ${ownerRole}`);
    } finally {
      await r.end({ timeout: 5 });
    }
  };

  return {
    ownerUrl,
    appUrl: withCredentials(adminBase, appRole, appPw, dbName),
    authUrl: withCredentials(adminBase, authRole, authPw, dbName),
    authRole,
    adminUrl: adminDbUrl,
    ownerRole,
    appRole,
    admin,
    cleanup,
  };
}
