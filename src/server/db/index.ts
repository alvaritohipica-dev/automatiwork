/**
 * Puerta de entrada a la base de datos para el resto de la aplicación.
 *
 *   import { withUserContext } from "@/server/db";
 *   const filas = await withUserContext(session.userId, (tx) => tx`select ...`);
 *
 * No se exporta el pool: no hay forma "cómoda" de consultar sin contexto.
 */
import "server-only";
import postgres from "postgres";
import { normalizePostgresUrl } from "@/lib/postgres-url";
import { serverEnv } from "@/server/env";
import { assertSafeConnection } from "./safety";
import { runAsUser, type Tx } from "./user-context";

export type { Tx };

type Db = { sql: postgres.Sql; ready: Promise<void> };

const globalForDb = globalThis as unknown as { __awDb?: Db };

function db(): Db {
  if (globalForDb.__awDb) return globalForDb.__awDb;

  const sql = postgres(normalizePostgresUrl(serverEnv().DATABASE_URL), {
    // Compatible con poolers en modo transacción (Neon, PgBouncer).
    prepare: false,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    onnotice: () => {},
  });
  const ready = assertSafeConnection(sql);
  // Evita "unhandled rejection"; el error se relanza en cada uso.
  ready.catch(() => {});

  globalForDb.__awDb = { sql, ready };
  return globalForDb.__awDb;
}

export async function withUserContext<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const { sql, ready } = db();
  await ready;
  return runAsUser(sql, userId, fn);
}
