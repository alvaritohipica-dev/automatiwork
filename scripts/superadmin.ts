/**
 * Nombra (o retira) al administrador de la plataforma.
 *
 *   npm run admin:superadmin -- correo@ejemplo.es
 *   npm run admin:superadmin -- correo@ejemplo.es --quitar
 *
 * Usa DATABASE_URL_MIGRATIONS (propietario). La cuenta debe existir ya.
 */
import postgres from "postgres";

const url = process.env.DATABASE_URL_MIGRATIONS;
const email = process.argv[2];
const remove = process.argv.includes("--quitar");

if (!url) {
  console.error("Falta la variable DATABASE_URL_MIGRATIONS.");
  process.exit(1);
}
if (!email || !email.includes("@")) {
  console.error("Uso: npm run admin:superadmin -- correo@ejemplo.es [--quitar]");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  await sql`select app.set_superadmin(${email}, ${!remove})`;
  console.log(remove ? "Permiso de administrador retirado." : "Listo: esa cuenta ya es administradora de la plataforma.");
} catch (error) {
  console.error("No se pudo:", error instanceof Error ? error.message : "error desconocido");
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
