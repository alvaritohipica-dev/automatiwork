/**
 * Aplicador de migraciones SQL.
 *
 * - Lee `db/migrations/NNNN_nombre.sql` en orden.
 * - Cada migración va en su propia transacción: o se aplica entera o nada.
 * - Guarda nombre y huella (SHA-256) en `app_meta.schema_migrations`.
 *   Si una migración ya aplicada se modifica, se detiene con error: las
 *   migraciones aplicadas no se editan, se añade una nueva.
 * - Usa un bloqueo para que dos despliegues no migren a la vez.
 *
 * Se ejecuta con el usuario PROPIETARIO de la base (DATABASE_URL_MIGRATIONS),
 * nunca con el de la aplicación.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import { normalizePostgresUrl } from "../src/lib/postgres-url.ts";

const MIGRATION_FILE = /^\d{4}_[a-z0-9_]+\.sql$/;
const LOCK_KEY = 0x4157_4d47; // "AWMG"

export type MigrationResult = { applied: string[]; skipped: string[] };

export async function applyMigrations(
  connectionUrl: string,
  migrationsDir: string,
  log: (msg: string) => void = () => {},
): Promise<MigrationResult> {
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith(".sql")).sort();
  const invalid = files.filter((f) => !MIGRATION_FILE.test(f));
  if (invalid.length > 0) {
    throw new Error(`Nombres de migración no válidos: ${invalid.join(", ")}`);
  }

  // Una sola conexión: el bloqueo consultivo pertenece a la conexión.
  const sql = postgres(normalizePostgresUrl(connectionUrl), { max: 1, prepare: false, onnotice: () => {} });
  const result: MigrationResult = { applied: [], skipped: [] };

  try {
    await sql`select pg_advisory_lock(${LOCK_KEY})`;

    await sql`create schema if not exists app_meta`;
    await sql`revoke all on schema app_meta from public`;
    await sql`
      create table if not exists app_meta.schema_migrations (
        name text primary key,
        checksum text not null,
        applied_at timestamptz not null default now()
      )`;

    const rows = await sql<{ name: string; checksum: string }[]>`
      select name, checksum from app_meta.schema_migrations`;
    const applied = new Map(rows.map((r) => [r.name, r.checksum]));

    for (const file of files) {
      const content = await readFile(path.join(migrationsDir, file), "utf8");
      const checksum = createHash("sha256").update(content).digest("hex");
      const previous = applied.get(file);

      if (previous !== undefined) {
        if (previous !== checksum) {
          throw new Error(
            `La migración ${file} ya estaba aplicada y su contenido ha cambiado. ` +
              `No edites migraciones aplicadas: crea una nueva.`,
          );
        }
        result.skipped.push(file);
        continue;
      }

      await sql.begin(async (tx) => {
        await tx.unsafe(content).simple();
        await tx`insert into app_meta.schema_migrations (name, checksum) values (${file}, ${checksum})`;
      });
      result.applied.push(file);
      log(`Aplicada ${file}`);
    }

    // Comprobación final: ninguna tabla de negocio sin RLS forzada.
    const unsafe = await findTablesWithoutForcedRls(sql);
    if (unsafe.length > 0) {
      throw new Error(`Tablas sin RLS activada y forzada: ${unsafe.join(", ")}`);
    }

    return result;
  } finally {
    await sql`select pg_advisory_unlock(${LOCK_KEY})`.catch(() => {});
    await sql.end({ timeout: 5 });
  }
}

/** Esquemas con datos de negocio: todas sus tablas deben tener RLS forzada. */
export const RLS_SCHEMAS = ["public", "app"] as const;

export async function findTablesWithoutForcedRls(sql: postgres.Sql): Promise<string[]> {
  const rows = await sql<{ table_name: string }[]>`
    select n.nspname || '.' || c.relname as table_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p')
      and n.nspname = any(${RLS_SCHEMAS as unknown as string[]})
      and not (c.relrowsecurity and c.relforcerowsecurity)
    order by 1`;
  return rows.map((r) => r.table_name);
}
