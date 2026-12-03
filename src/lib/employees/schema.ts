/**
 * Ficha de empleado: opciones, etiquetas y validación del formulario.
 * Lógica pura; la base de datos repite las reglas importantes.
 */
import { z } from "zod";
import { isValidPersonalDocument, normalizeIdNumber } from "@/lib/validation/spanish-ids";

export const DOCUMENT_TYPES = [
  { value: "dni", label: "DNI" },
  { value: "nie", label: "NIE" },
  { value: "pasaporte", label: "Pasaporte" },
] as const;

export const CONTRACT_TYPES = [
  { value: "indefinido", label: "Indefinido" },
  { value: "temporal", label: "Temporal" },
  { value: "fijo_discontinuo", label: "Fijo discontinuo" },
  { value: "practicas", label: "Prácticas" },
  { value: "formacion", label: "Formación" },
  { value: "otro", label: "Otro" },
] as const;

export const WORKDAYS = [
  { value: "completa", label: "Completa" },
  { value: "parcial", label: "Parcial" },
] as const;

export const EMPLOYEE_STATUSES = [
  { value: "activo", label: "Activo" },
  { value: "baja", label: "De baja" },
  { value: "finalizado", label: "Contrato finalizado" },
] as const;

type Values<T extends readonly { value: string }[]> = T[number]["value"];
export type DocumentType = Values<typeof DOCUMENT_TYPES>;
export type ContractType = Values<typeof CONTRACT_TYPES>;
export type Workday = Values<typeof WORKDAYS>;
export type EmployeeStatus = Values<typeof EMPLOYEE_STATUSES>;

export function labelOf(options: readonly { value: string; label: string }[], value: string | null | undefined): string {
  return options.find((o) => o.value === value)?.label ?? "—";
}

const values = <T extends readonly { value: string }[]>(opts: T) =>
  opts.map((o) => o.value) as unknown as [Values<T>, ...Values<T>[]];

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => (v === "" ? null : v));

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function isRealDate(v: string): boolean {
  if (!DATE_RE.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const requiredDate = (message: string) => z.string().trim().refine(isRealDate, message);
const optionalDate = (message: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || isRealDate(v), message)
    .transform((v) => (v === "" ? null : v));

export const employeeFormSchema = z
  .object({
    firstName: z.string().trim().min(1, "Escribe el nombre.").max(80, "Máximo 80 caracteres."),
    lastName: z.string().trim().min(1, "Escribe los apellidos.").max(120, "Máximo 120 caracteres."),
    documentType: z.enum(values(DOCUMENT_TYPES), { error: "Elige el tipo de documento." }),
    documentNumber: z.string().transform(normalizeIdNumber),
    socialSecurityNumber: z
      .string()
      .transform((v) => v.replace(/[\s/.\-]/g, ""))
      .refine((v) => v === "" || /^\d{12}$/.test(v), "Debe tener 12 cifras.")
      .transform((v) => (v === "" ? null : v)),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .refine((v) => v === "" || (v.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)), "El correo no es válido.")
      .transform((v) => (v === "" ? null : v)),
    phone: z
      .string()
      .transform((v) => v.replace(/[\s().\-]/g, ""))
      .refine((v) => v === "" || /^\+?\d{9,15}$/.test(v), "Escribe un teléfono válido (9 a 15 cifras).")
      .transform((v) => (v === "" ? null : v)),
    birthDate: optionalDate("Fecha no válida."),
    jobTitle: optionalText(120, "Máximo 120 caracteres."),
    department: optionalText(120, "Máximo 120 caracteres."),
    contractType: z.enum(values(CONTRACT_TYPES), { error: "Elige el tipo de contrato." }),
    workday: z.enum(values(WORKDAYS), { error: "Elige la jornada." }),
    hireDate: requiredDate("Escribe la fecha de alta."),
    endDate: optionalDate("Fecha no válida."),
    status: z.enum(values(EMPLOYEE_STATUSES), { error: "Elige el estado." }),
    notes: optionalText(2000, "Máximo 2000 caracteres."),
  })
  .superRefine((d, ctx) => {
    if (!isValidPersonalDocument(d.documentType, d.documentNumber)) {
      ctx.addIssue({
        code: "custom",
        path: ["documentNumber"],
        message:
          d.documentType === "pasaporte"
            ? "El pasaporte debe tener de 5 a 20 letras o cifras."
            : `El ${d.documentType.toUpperCase()} no es válido: revisa los números y la letra.`,
      });
    }
    if (d.endDate && d.endDate < d.hireDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "No puede ser anterior a la fecha de alta." });
    }
    if (d.status === "finalizado" && !d.endDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "Indica la fecha de fin del contrato." });
    }
    if (d.birthDate && (d.birthDate < "1900-01-01" || d.birthDate > d.hireDate)) {
      ctx.addIssue({ code: "custom", path: ["birthDate"], message: "La fecha de nacimiento no es válida." });
    }
  });

export type EmployeeFormData = z.output<typeof employeeFormSchema>;

/** Columnas de la tabla `employees` a partir del formulario validado. */
export function toEmployeeRow(d: EmployeeFormData) {
  return {
    first_name: d.firstName,
    last_name: d.lastName,
    document_type: d.documentType,
    document_number: d.documentNumber,
    social_security_number: d.socialSecurityNumber,
    email: d.email,
    phone: d.phone,
    birth_date: d.birthDate,
    job_title: d.jobTitle,
    department: d.department,
    contract_type: d.contractType,
    workday: d.workday,
    hire_date: d.hireDate,
    end_date: d.endDate,
    status: d.status,
    notes: d.notes,
  };
}

export type EmployeeRow = ReturnType<typeof toEmployeeRow>;

/** Valores para rellenar el formulario a partir de una fila guardada. */
export function toFormValues(row: Partial<Record<keyof EmployeeRow, string | null>>): Record<string, string> {
  const v = (x: string | null | undefined) => x ?? "";
  return {
    firstName: v(row.first_name),
    lastName: v(row.last_name),
    documentType: v(row.document_type),
    documentNumber: v(row.document_number),
    socialSecurityNumber: v(row.social_security_number),
    email: v(row.email),
    phone: v(row.phone),
    birthDate: v(row.birth_date),
    jobTitle: v(row.job_title),
    department: v(row.department),
    contractType: v(row.contract_type),
    workday: v(row.workday),
    hireDate: v(row.hire_date),
    endDate: v(row.end_date),
    status: v(row.status),
    notes: v(row.notes),
  };
}
