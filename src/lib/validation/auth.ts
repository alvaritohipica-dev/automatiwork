/**
 * Validación de formularios de acceso (lógica pura, compartida).
 */
import { z } from "zod";

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX_BYTES = 72;

export const emailSchema = z
  .string({ error: "Escribe tu correo." })
  .trim()
  .toLowerCase()
  .min(3, "Escribe tu correo.")
  .max(254, "El correo es demasiado largo.")
  .email("El correo no tiene un formato válido.");

export const passwordSchema = z
  .string({ error: "Escribe una contraseña." })
  .min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres.`)
  .refine(
    (v) => new TextEncoder().encode(v).length <= PASSWORD_MAX_BYTES,
    "La contraseña es demasiado larga (máximo 72 bytes; los acentos y símbolos ocupan más).",
  );

export const nameSchema = z
  .string({ error: "Escribe tu nombre." })
  .trim()
  .min(2, "Escribe tu nombre.")
  .max(120, "El nombre es demasiado largo.");

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Escribe tu contraseña.").max(200),
});

export const signUpSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    passwordConfirm: z.string(),
    acceptTerms: z.literal("on", { error: "Debes aceptar las condiciones y la política de privacidad." }),
  })
  .refine((d) => d.password === d.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "Las contraseñas no coinciden.",
  });

export const requestResetSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(10).max(2000),
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((d) => d.password === d.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "Las contraseñas no coinciden.",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Escribe tu contraseña actual.").max(200),
    password: passwordSchema,
    passwordConfirm: z.string(),
  })
  .refine((d) => d.password === d.passwordConfirm, {
    path: ["passwordConfirm"],
    message: "Las contraseñas no coinciden.",
  })
  .refine((d) => d.password !== d.currentPassword, {
    path: ["password"],
    message: "La nueva contraseña debe ser distinta de la actual.",
  });

/** Convierte un FormData en objeto plano (solo strings). */
export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") out[k] = v;
  return out;
}

/** Primer error de cada campo, para mostrarlo bajo el campo. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
