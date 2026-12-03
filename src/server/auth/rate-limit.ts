/**
 * Límite de intentos (ventana fija) guardado en PostgreSQL, en la tabla
 * auth."rateLimit". Funciona con varias instancias del servidor (Vercel).
 *
 * Las claves se guardan como huella (HMAC), nunca la IP o el correo en claro.
 */
import { createHmac } from "node:crypto";
import type { Pool } from "pg";

export type RateRule = { windowSeconds: number; max: number };

export const RATE_RULES = {
  signIn: { windowSeconds: 15 * 60, max: 10 },
  signInPerEmail: { windowSeconds: 15 * 60, max: 5 },
  signUp: { windowSeconds: 60 * 60, max: 5 },
  passwordResetRequest: { windowSeconds: 60 * 60, max: 5 },
  passwordResetPerEmail: { windowSeconds: 60 * 60, max: 3 },
  resendVerification: { windowSeconds: 60 * 60, max: 5 },
  tokenRedeem: { windowSeconds: 15 * 60, max: 20 },
  changePassword: { windowSeconds: 15 * 60, max: 5 },
} satisfies Record<string, RateRule>;

export function rateKey(secret: string, ...parts: string[]): string {
  return createHmac("sha256", secret).update(parts.join("\u0000")).digest("base64url");
}

/** Cuenta un intento. Devuelve true si está permitido, false si se pasó del límite. */
export async function hitRateLimit(pool: Pool, key: string, rule: RateRule, now = Date.now()): Promise<boolean> {
  const windowStart = now - rule.windowSeconds * 1000;
  const { rows } = await pool.query<{ count: number }>(
    `insert into auth."rateLimit" ("key", "count", "lastRequest")
     values ($1, 1, $2)
     on conflict ("key") do update set
       "count" = case when auth."rateLimit"."lastRequest" < $3 then 1 else auth."rateLimit"."count" + 1 end,
       "lastRequest" = case when auth."rateLimit"."lastRequest" < $3 then $2 else auth."rateLimit"."lastRequest" end
     returning "count"`,
    [key, now, windowStart],
  );
  return (rows[0]?.count ?? Number.POSITIVE_INFINITY) <= rule.max;
}
