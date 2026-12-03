/**
 * Variables de entorno del SERVIDOR. Nunca se importan desde el navegador
 * (`server-only` hace fallar la compilación si alguien lo intenta).
 */
import "server-only";
import { z } from "zod";

const postgresUrl = z
  .string()
  .min(1)
  .refine((v) => /^postgres(ql)?:\/\//.test(v), "Debe empezar por postgres:// o postgresql://");

const serverEnvSchema = z.object({
  /** Usuario de la APLICACIÓN (sin privilegios). Nunca el propietario. */
  DATABASE_URL: postgresUrl,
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
