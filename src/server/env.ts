/**
 * Variables de entorno del SERVIDOR. Nunca se importan desde el navegador
 * (`server-only` hace fallar la compilación si alguien lo intenta).
 * Ver .env.example para la explicación de cada una.
 */
import "server-only";
import { z } from "zod";

const postgresUrl = z
  .string()
  .min(1)
  .refine((v) => /^postgres(ql)?:\/\//.test(v), "Debe empezar por postgres:// o postgresql://");

const isProduction = process.env.NODE_ENV === "production";

const serverEnvSchema = z
  .object({
    /** Usuario de la APLICACIÓN (sin privilegios). Nunca el propietario. */
    DATABASE_URL: postgresUrl,
    /** Usuario del servicio de autenticación (solo esquema auth). */
    AUTH_DATABASE_URL: postgresUrl,
    /** Dirección pública de la aplicación, sin barra final. */
    APP_URL: z
      .string()
      .url()
      .transform((v) => v.replace(/\/+$/, "")),
    /** Secreto para firmar sesiones y enlaces. Mínimo 32 caracteres aleatorios. */
    BETTER_AUTH_SECRET: z.string().min(32),
    /** "true" para permitir que cualquiera cree cuenta. Por defecto, cerrado. */
    REGISTRATION_OPEN: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
    /** Correo transaccional (Resend). Obligatorio en producción. */
    RESEND_API_KEY: z.string().startsWith("re_").optional(),
    /** Remitente verificado, p. ej. "AUTOMATIWORK <no-responder@tudominio.es>". */
    EMAIL_FROM: z.string().min(3).optional(),
    /** Almacén de archivos S3-compatible (Cloudflare R2). */
    S3_ENDPOINT: z.string().url(),
    S3_REGION: z.string().min(1).default("auto"),
    S3_BUCKET: z.string().min(3),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
  })
  .superRefine((env, ctx) => {
    if (isProduction) {
      if (!env.RESEND_API_KEY) ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "obligatoria en producción" });
      if (!env.EMAIL_FROM) ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: "obligatoria en producción" });
      if (!env.APP_URL.startsWith("https://"))
        ctx.addIssue({ code: "custom", path: ["APP_URL"], message: "debe usar https en producción" });
    }
    if (env.DATABASE_URL === env.AUTH_DATABASE_URL) {
      ctx.addIssue({ code: "custom", path: ["AUTH_DATABASE_URL"], message: "debe ser un usuario distinto de DATABASE_URL" });
    }
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    // Solo los NOMBRES de las variables con problemas, nunca sus valores.
    const names = [...new Set(parsed.error.issues.map((i) => String(i.path[0])))];
    throw new Error(`Variables de entorno del servidor no válidas o ausentes: ${names.join(", ")}`);
  }
  cached = parsed.data;
  return cached;
}

export { isProduction };
