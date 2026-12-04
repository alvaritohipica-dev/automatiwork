/**
 * Nombra (o retira) al administrador de la plataforma.
 *
 *   npm run admin:superadmin -- correo@ejemplo.es
 *   npm run admin:superadmin -- correo@ejemplo.es --quitar
 *
 * Si no se pasa el correo, se usa la variable SUPERADMIN_EMAIL (así funciona el
 * botón de GitHub sin que el correo aparezca en los registros públicos).
 *
 * Usa DATABASE_URL_MIGRATIONS (propietario). La cuenta debe existir ya.
 */
import postgres from "postgres";
import { normalizePostgresUrl } from "../src/lib/postgres-url.ts";

const url = process.env.DATABASE_URL_MIGRATIONS;
const arg = process.argv[2];
const email = arg && !arg.startsWith("--") ? arg : process.env.SUPERADMIN_EMAIL?.trim();
const remove = process.argv.includes("--quitar");

if (!url) {
  console.error("Falta la variable DATABASE_URL_MIGRATIONS.");
  process.exit(1);
}
if (!email || !email.includes("@")) {
  console.error("Uso: npm run admin:superadmin -- correo@ejemplo.es [--quitar]  (o la variable SUPERADMIN_EMAIL)");
  process.exit(1);
}

const sql = postgres(normalizePostgresUrl(url), { max: 1, onnotice: () => {} });
try {
  await sql`select app.set_superadmin(${email}, ${!remove})`;
  console.log(remove ? "Permiso de administrador retirado." : "Listo: esa cuenta ya es administradora de la plataforma.");
} catch (error) {
  console.error("No se pudo:", error instanceof Error ? error.message : "error desconocido");
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
