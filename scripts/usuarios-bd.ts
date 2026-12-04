/**
 * Crea (o actualiza la contraseña de) los dos usuarios con los que se conecta
 * la aplicación y comprueba que son seguros. Ver db/roles.ts.
 *
 * Variables: DATABASE_URL_MIGRATIONS (propietario), APP_DB_PASSWORD, AUTH_DB_PASSWORD.
 * No imprime contraseñas ni direcciones.
 */
import postgres from "postgres";
import { APP_USER, AUTH_USER, ensureAppRoles, SAFE_PASSWORD, verifyAppRoles } from "../db/roles.ts";
import { normalizePostgresUrl } from "../src/lib/postgres-url.ts";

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
try {
  await ensureAppRoles(owner, appPw, authPw);
  console.log("Usuarios creados o actualizados.");
  await verifyAppRoles(ownerUrl, appPw, authPw);
  console.log(`Comprobado: ${APP_USER} y ${AUTH_USER} se conectan y son seguros.`);
} catch (error) {
  console.error("No se pudo:", error instanceof Error ? error.message : "error desconocido");
  process.exitCode = 1;
} finally {
  await owner.end({ timeout: 5 });
}
