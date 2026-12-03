/** Estado que devuelven las acciones de formulario a la interfaz. */
export type FormState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Record<string, string>;
  /** Valores para volver a rellenar el formulario (nunca contraseñas). */
  values?: Record<string, string>;
};

export const initialFormState: FormState = { status: "idle" };

export function withoutSecrets(values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) {
    if (/password|token/i.test(k)) continue;
    out[k] = v;
  }
  return out;
}
