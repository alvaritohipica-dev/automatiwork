/**
 * Contexto de usuario por petición: la ÚNICA forma en que la aplicación lee o
 * escribe datos de negocio.
 *
 * En cada llamada:
 *   1. Abre una transacción.
 *   2. `set local role aw_authenticated`: entra en el rol sin privilegios
 *      especiales, sujeto a RLS.
 *   3. Fija `app.user_id` SOLO para esta transacción (`set_config(..., true)`).
 *   4. Ejecuta tus consultas.
 *   5. Al terminar (bien o mal) la transacción se cierra y PostgreSQL deshace
 *      rol e identidad. La conexión vuelve al pool limpia, también con un pooler
 *      en modo transacción (Neon/PgBouncer).
 *
 * El `userId` debe salir siempre de la sesión verificada en el servidor, nunca
 * de un formulario.
 */
import type postgres from "postgres";

export type Tx = postgres.TransactionSql;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const APP_ROLE = "aw_authenticated";

export class InvalidUserContextError extends Error {
  constructor() {
    super("Identificador de usuario no válido para el contexto de base de datos.");
    this.name = "InvalidUserContextError";
  }
}

export async function runAsUser<T>(
  sql: postgres.Sql,
  userId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (typeof userId !== "string" || !UUID_RE.test(userId)) {
    throw new InvalidUserContextError();
  }

  const result = await sql.begin(async (tx) => {
    // Nombre de rol constante: no viene de ninguna entrada externa.
    await tx.unsafe(`set local role ${APP_ROLE}`);
    await tx`select set_config('app.user_id', ${userId.toLowerCase()}, true)`;
    return fn(tx);
  });
  return result as T;
}
