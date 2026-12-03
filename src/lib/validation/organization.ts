import { z } from "zod";
import { isValidTaxId, normalizeIdNumber } from "./spanish-ids";

export const organizationSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre de la empresa (mínimo 2 caracteres).").max(120, "Máximo 120 caracteres."),
  taxId: z
    .string()
    .transform(normalizeIdNumber)
    .refine((v) => v === "" || isValidTaxId(v), "El NIF/CIF no es válido. Revisa números y letra.")
    .transform((v) => (v === "" ? null : v)),
});
