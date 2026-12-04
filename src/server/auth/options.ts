/**
 * Configuración de Better Auth, en forma de función para poder construirla
 * también en las pruebas (con una base de datos efímera y un "buzón" falso).
 *
 * Decisiones de seguridad:
 *   - Identificadores UUID (los mismos que usa la base para RLS).
 *   - Tablas en el esquema `auth`, con un usuario de base propio que no puede
 *     tocar los datos de negocio.
 *   - Correo obligatorio confirmado antes de iniciar sesión.
 *   - Contraseña de 10 a 72 caracteres (y 72 bytes, se valida en el formulario).
 *   - Al restablecer contraseña se cierran todas las sesiones.
 *   - Los enlaces de correo llevan a NUESTRAS páginas, que piden pulsar un botón
 *     (así los antivirus de correo que "abren" enlaces no los gastan).
 *   - Límite de intentos propio, guardado en la base (funciona en Vercel).
 *   - Cuentas suspendidas: no pueden crear sesión.
 */
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import type { Pool } from "pg";

export type AuthMailer = {
  sendVerification(to: string, link: string): Promise<void>;
  sendPasswordReset(to: string, link: string): Promise<void>;
  sendSignUpAttemptOnExisting(to: string, loginLink: string): Promise<void>;
};

export type AuthDeps = {
  pool: Pool;
  appUrl: string;
  secret: string;
  /** ¿Puede este correo crear una cuenta nueva? (registro abierto o administrador) */
  canSignUp: (email: string) => boolean;
  mailer: AuthMailer;
  secureCookies: boolean;
  /** Devuelve false si la cuenta está suspendida o no existe su perfil. */
  isAccountActive: (userId: string) => Promise<boolean>;
};

export const SESSION_HOURS = 12;

export function buildAuthOptions(deps: AuthDeps) {
  const link = (path: string, token: string) =>
    `${deps.appUrl}${path}?token=${encodeURIComponent(token)}`;

  return {
    appName: "AUTOMATIWORK",
    baseURL: deps.appUrl,
    basePath: "/api/auth",
    secret: deps.secret,
    database: deps.pool,
    trustedOrigins: [deps.appUrl],
    telemetry: { enabled: false },
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies: deps.secureCookies,
      cookiePrefix: "aw",
    },
    emailAndPassword: {
      enabled: true,
      // El permiso real lo decide canSignUp (ver databaseHooks.user).
      disableSignUp: false,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 10,
      maxPasswordLength: 72,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, token }) => {
        await deps.mailer.sendPasswordReset(user.email, link("/restablecer-contrasena", token));
      },
      onExistingUserSignUp: async ({ user }) => {
        await deps.mailer.sendSignUpAttemptOnExisting(user.email, `${deps.appUrl}/entrar`);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: false,
      expiresIn: 24 * 60 * 60,
      sendVerificationEmail: async ({ user, token }) => {
        await deps.mailer.sendVerification(user.email, link("/confirmar-correo", token));
      },
    },
    session: {
      expiresIn: SESSION_HOURS * 60 * 60,
      updateAge: 60 * 60,
    },
    // La app no expone las rutas HTTP de Better Auth: llama a su API desde el
    // servidor. Su limitador solo actúa en esas rutas, así que usamos el
    // nuestro (src/server/auth/rate-limit.ts), que también guarda en la base.
    rateLimit: { enabled: false },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (!deps.canSignUp(user.email.toLowerCase())) {
              throw new APIError("FORBIDDEN", { code: "SIGN_UP_CLOSED", message: "Registro cerrado" });
            }
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            if (!(await deps.isAccountActive(session.userId))) {
              throw new APIError("FORBIDDEN", { code: "ACCOUNT_SUSPENDED", message: "Cuenta no disponible" });
            }
          },
        },
      },
    },
    plugins: [nextCookies()],
  } satisfies BetterAuthOptions;
}

export function createAuth(deps: AuthDeps) {
  return betterAuth(buildAuthOptions(deps));
}

export type Auth = ReturnType<typeof createAuth>;
