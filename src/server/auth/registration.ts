/**
 * Quién puede crear cuenta.
 *
 *  - REGISTRATION_OPEN=true → cualquiera.
 *  - Si no, solo ADMIN_EMAIL (para que el dueño cree su cuenta sin abrir el
 *    registro a todo el mundo). Al resto se le responde igual que si se hubiera
 *    registrado, sin enviarle nada: no se revela quién es el administrador.
 */
import "server-only";
import { serverEnv } from "@/server/env";

export function signUpAllowedFor(email: string): boolean {
  const env = serverEnv();
  if (env.REGISTRATION_OPEN) return true;
  return env.ADMIN_EMAIL !== undefined && email.trim().toLowerCase() === env.ADMIN_EMAIL;
}

/** ¿Se muestra el formulario de registro? */
export async function signUpFormVisible(): Promise<boolean> {
  const env = serverEnv();
  if (env.REGISTRATION_OPEN) return true;
  if (!env.ADMIN_EMAIL) return false;
  // Solo mientras la cuenta del administrador no exista todavía.
  const { getAuthPool } = await import("./index");
  const pool = await getAuthPool();
  const { rows } = await pool.query(`select 1 from "user" where lower(email) = $1 limit 1`, [env.ADMIN_EMAIL]);
  return rows.length === 0;
}
