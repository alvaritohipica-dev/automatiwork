/**
 * Uso:  npm run db:migrate
 * Necesita la variable DATABASE_URL_MIGRATIONS (usuario propietario de la base).
 */
import path from "node:path";
import { applyMigrations } from "../db/migrate.ts";

const url = process.env.DATABASE_URL_MIGRATIONS;
if (!url) {
  console.error("Falta la variable DATABASE_URL_MIGRATIONS (usuario propietario de la base).");
  process.exit(1);
}

try {
  const { applied, skipped } = await applyMigrations(
    url,
    path.join(import.meta.dirname, "..", "db", "migrations"),
    (msg) => console.log(msg),
  );
  console.log(`Listo. Aplicadas: ${applied.length}. Ya estaban: ${skipped.length}.`);
} catch (error) {
  // No se imprime la URL ni nada que pueda contener la contraseña.
  console.error("Error al migrar:", error instanceof Error ? error.message : "desconocido");
  process.exit(1);
}
