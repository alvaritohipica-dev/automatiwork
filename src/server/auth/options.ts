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
 *   - Límite de intentos guardado en la base (funciona en Vercel).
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
  registrationOpen: boolean;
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
      disableSignUp: !deps.registrationOpen,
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
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60 * 60, max: 5 },
        "/request-password-reset": { window: 60 * 60, max: 5 },
        "/send-verification-email": { window: 60 * 60, max: 5 },
        "/reset-password": { window: 60 * 15, max: 10 },
        "/verify-email": { window: 60 * 15, max: 10 },
        "/change-password": { window: 60 * 15, max: 5 },
      },
    },
    databaseHooks: {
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
