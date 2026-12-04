/**
 * Instancia única de Better Auth para el servidor.
 */
import "server-only";
import { Pool } from "pg";
import { mailer } from "@/server/email/send";
import { normalizePostgresUrl } from "@/lib/postgres-url";
import { isProduction, serverEnv } from "@/server/env";
import { createAuth, type Auth } from "./options";
import { signUpAllowedFor } from "./registration";
import { assertSafeAuthConnection } from "./safety";

type AuthState = { auth: Auth; pool: Pool; ready: Promise<void> };

const globalForAuth = globalThis as unknown as { __awAuth?: AuthState };

function state(): AuthState {
  if (globalForAuth.__awAuth) return globalForAuth.__awAuth;
  const env = serverEnv();
  const pool = new Pool({
    connectionString: normalizePostgresUrl(env.AUTH_DATABASE_URL),
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
  });
  const ready = assertSafeAuthConnection(pool);
  ready.catch(() => {});

  const auth = createAuth({
    pool,
    appUrl: env.APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    canSignUp: (email) => signUpAllowedFor(email),
    secureCookies: isProduction,
    mailer,
    isAccountActive: async (userId) => {
      const { rows } = await pool.query<{ ok: boolean }>("select app.account_is_active($1) as ok", [userId]);
      return rows[0]?.ok === true;
    },
  });

  globalForAuth.__awAuth = { auth, pool, ready };
  return globalForAuth.__awAuth;
}

export async function getAuth(): Promise<Auth> {
  const s = state();
  await s.ready;
  return s.auth;
}

export async function getAuthPool(): Promise<Pool> {
  const s = state();
  await s.ready;
  return s.pool;
}
