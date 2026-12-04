"use server";

/**
 * Acciones de acceso. Reglas:
 *   - Mensajes neutros: nunca revelan si un correo tiene cuenta.
 *   - Límite de intentos por IP y por correo.
 *   - Nada de lo que escribe el usuario decide a dónde se redirige, salvo
 *     rutas internas validadas.
 */
import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, getAuthPool } from "@/server/auth";
import { hitRateLimit, RATE_RULES, rateKey, type RateRule } from "@/server/auth/rate-limit";
import { requireSession } from "@/server/auth/session";
import { signUpAllowedFor } from "@/server/auth/registration";
import { serverEnv } from "@/server/env";
import { clientIp, safeNextPath } from "@/server/request";
import { type FormState, withoutSecrets } from "@/lib/forms";
import {
  changePasswordSchema,
  emailSchema,
  fieldErrors,
  formToObject,
  requestResetSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";

const TOO_MANY = "Demasiados intentos. Espera unos minutos y vuelve a probar.";
const GENERIC = "No se ha podido completar la operación. Inténtalo de nuevo en unos minutos.";

async function allowed(rule: RateRule, ...parts: string[]): Promise<boolean> {
  const pool = await getAuthPool();
  return hitRateLimit(pool, rateKey(serverEnv().BETTER_AUTH_SECRET, ...parts), rule);
}

function apiCode(error: unknown): string | undefined {
  if (!isAPIError(error)) return undefined;
  const body = error.body as { code?: string } | undefined;
  return body?.code;
}

// ---------------------------------------------------------------------------
// Entrar
// ---------------------------------------------------------------------------
export async function signInAction(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formToObject(form);
  const values = withoutSecrets(raw);
  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values };

  const ip = await clientIp();
  if (!(await allowed(RATE_RULES.signIn, "signin-ip", ip)) || !(await allowed(RATE_RULES.signInPerEmail, "signin-email", parsed.data.email))) {
    return { status: "error", message: TOO_MANY, values };
  }

  try {
    const auth = await getAuth();
    await auth.api.signInEmail({
      body: { email: parsed.data.email, password: parsed.data.password, rememberMe: false },
      headers: await headers(),
    });
  } catch (error) {
    const code = apiCode(error);
    if (code === "EMAIL_NOT_VERIFIED") {
      return {
        status: "error",
        message: "Tu correo aún no está confirmado. Te hemos enviado un enlace nuevo para confirmarlo.",
        values,
      };
    }
    if (code === "ACCOUNT_SUSPENDED") {
      return { status: "error", message: "No es posible acceder con esta cuenta. Escribe al soporte.", values };
    }
    if (isAPIError(error)) return { status: "error", message: "Correo o contraseña incorrectos.", values };
    console.error("Error al iniciar sesión", error instanceof Error ? error.name : "desconocido");
    return { status: "error", message: GENERIC, values };
  }

  redirect(safeNextPath(raw.next));
}

// ---------------------------------------------------------------------------
// Registro
// ---------------------------------------------------------------------------
export async function signUpAction(_prev: FormState, form: FormData): Promise<FormState> {
  const env = serverEnv();
  if (!env.REGISTRATION_OPEN && !env.ADMIN_EMAIL) {
    return { status: "error", message: "El registro de cuentas nuevas está cerrado en este momento." };
  }
  const raw = formToObject(form);
  const values = withoutSecrets(raw);
  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values };

  if (!(await allowed(RATE_RULES.signUp, "signup-ip", await clientIp()))) {
    return { status: "error", message: TOO_MANY, values };
  }

  // Registro cerrado salvo para el administrador: al resto se le responde
  // igual que si se hubiera registrado, sin crear nada ni enviar correo.
  if (!signUpAllowedFor(parsed.data.email)) redirect("/registro/revisa-tu-correo");

  try {
    const auth = await getAuth();
    await auth.api.signUpEmail({
      body: { name: parsed.data.name, email: parsed.data.email, password: parsed.data.password },
      headers: await headers(),
    });
  } catch (error) {
    // Cualquier error de validación de Better Auth se muestra de forma genérica.
    if (!isAPIError(error)) {
      console.error("Error en el registro", error instanceof Error ? error.name : "desconocido");
      return { status: "error", message: GENERIC, values };
    }
    if (apiCode(error) === "PASSWORD_TOO_SHORT" || apiCode(error) === "PASSWORD_TOO_LONG") {
      return { status: "error", errors: { password: "La contraseña no cumple los requisitos." }, values };
    }
    // Para el resto (incluido "ya existe"), el mismo mensaje que en el éxito.
  }

  redirect("/registro/revisa-tu-correo");
}

// ---------------------------------------------------------------------------
// Confirmar correo (desde el enlace, pulsando un botón)
// ---------------------------------------------------------------------------
export async function verifyEmailAction(_prev: FormState, form: FormData): Promise<FormState> {
  const token = form.get("token");
  if (typeof token !== "string" || token.length < 10 || token.length > 4000) {
    return { status: "error", message: "El enlace no es válido. Pide uno nuevo desde la página de acceso." };
  }
  if (!(await allowed(RATE_RULES.tokenRedeem, "verify-ip", await clientIp()))) {
    return { status: "error", message: TOO_MANY };
  }
  try {
    const auth = await getAuth();
    await auth.api.verifyEmail({ query: { token } });
  } catch (error) {
    if (isAPIError(error)) {
      return {
        status: "error",
        message: "El enlace no es válido o ha caducado. Intenta entrar con tu correo y contraseña: te enviaremos uno nuevo.",
      };
    }
    console.error("Error al confirmar correo", error instanceof Error ? error.name : "desconocido");
    return { status: "error", message: GENERIC };
  }
  redirect("/entrar?aviso=correo-confirmado");
}

// ---------------------------------------------------------------------------
// Reenviar confirmación
// ---------------------------------------------------------------------------
export async function resendVerificationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { status: "error", errors: { email: parsed.error.issues[0].message } };
  const neutral: FormState = {
    status: "success",
    message: "Si hay una cuenta pendiente de confirmar con ese correo, te hemos enviado un enlace nuevo.",
  };
  if (!(await allowed(RATE_RULES.resendVerification, "resend-ip", await clientIp()))) {
    return { status: "error", message: TOO_MANY };
  }
  if (!(await allowed(RATE_RULES.passwordResetPerEmail, "resend-email", parsed.data))) return neutral;
  try {
    const auth = await getAuth();
    await auth.api.sendVerificationEmail({ body: { email: parsed.data } });
  } catch {
    // Silencio deliberado: la respuesta es igual exista o no la cuenta.
  }
  return neutral;
}

// ---------------------------------------------------------------------------
// Recuperar contraseña
// ---------------------------------------------------------------------------
export async function requestPasswordResetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formToObject(form);
  const parsed = requestResetSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  const neutral: FormState = {
    status: "success",
    message: "Si existe una cuenta con ese correo, te hemos enviado un enlace para elegir una contraseña nueva. Revisa también la carpeta de correo no deseado.",
  };
  if (!(await allowed(RATE_RULES.passwordResetRequest, "reset-ip", await clientIp()))) {
    return { status: "error", message: TOO_MANY, values: raw };
  }
  // Límite por correo: se responde igual para no revelar nada.
  if (!(await allowed(RATE_RULES.passwordResetPerEmail, "reset-email", parsed.data.email))) return neutral;

  try {
    const auth = await getAuth();
    await auth.api.requestPasswordReset({
      body: { email: parsed.data.email, redirectTo: `${serverEnv().APP_URL}/restablecer-contrasena` },
    });
  } catch (error) {
    console.error("Error al pedir restablecimiento", error instanceof Error ? error.name : "desconocido");
  }
  return neutral;
}

export async function resetPasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const raw = formToObject(form);
  const parsed = resetPasswordSchema.safeParse(raw);
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    if (errors.token) return { status: "error", message: "El enlace no es válido. Pide uno nuevo." };
    return { status: "error", errors };
  }
  if (!(await allowed(RATE_RULES.tokenRedeem, "reset-redeem-ip", await clientIp()))) {
    return { status: "error", message: TOO_MANY };
  }
  try {
    const auth = await getAuth();
    await auth.api.resetPassword({ body: { newPassword: parsed.data.password, token: parsed.data.token } });
  } catch (error) {
    if (isAPIError(error)) {
      return { status: "error", message: "El enlace no es válido o ha caducado. Pide uno nuevo desde «¿Has olvidado tu contraseña?»." };
    }
    console.error("Error al restablecer contraseña", error instanceof Error ? error.name : "desconocido");
    return { status: "error", message: GENERIC };
  }
  redirect("/entrar?aviso=contrasena-cambiada");
}

// ---------------------------------------------------------------------------
// Cambiar contraseña (con sesión) y salir
// ---------------------------------------------------------------------------
export async function changePasswordAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireSession();
  const parsed = changePasswordSchema.safeParse(formToObject(form));
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error) };
  if (!(await allowed(RATE_RULES.changePassword, "change-pw", session.userId))) {
    return { status: "error", message: TOO_MANY };
  }
  try {
    const auth = await getAuth();
    await auth.api.changePassword({
      body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.password, revokeOtherSessions: true },
      headers: await headers(),
    });
  } catch (error) {
    if (apiCode(error) === "INVALID_PASSWORD") {
      return { status: "error", errors: { currentPassword: "La contraseña actual no es correcta." } };
    }
    console.error("Error al cambiar contraseña", error instanceof Error ? error.name : "desconocido");
    return { status: "error", message: GENERIC };
  }
  return { status: "success", message: "Contraseña cambiada. Se han cerrado tus otras sesiones abiertas." };
}

export async function signOutAction(): Promise<void> {
  try {
    const auth = await getAuth();
    await auth.api.signOut({ headers: await headers() });
  } catch {
    // Aunque falle en el servidor, el usuario sale a la página de acceso.
  }
  redirect("/entrar");
}
