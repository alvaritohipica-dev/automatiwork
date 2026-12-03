/** Textos del registro de actividad. */

const FIELD_LABELS: Record<string, string> = {
  first_name: "nombre",
  last_name: "apellidos",
  document_type: "tipo de documento",
  document_number: "documento",
  social_security_number: "nº Seguridad Social",
  email: "correo",
  phone: "teléfono",
  birth_date: "fecha de nacimiento",
  job_title: "puesto",
  department: "departamento",
  contract_type: "contrato",
  workday: "jornada",
  hire_date: "fecha de alta",
  end_date: "fecha de fin",
  status: "estado",
  notes: "notas",
  photo_path: "foto",
  name: "nombre",
  tax_id: "NIF/CIF",
};

const ENTITY: Record<string, string> = { empleado: "empleado", documento: "documento", empresa: "datos de la empresa" };
const ACTION: Record<string, string> = { crear: "Alta de", modificar: "Cambio en", eliminar: "Borrado de" };

export function describeActivity(item: {
  entity: string;
  action: string;
  changed_fields: string[];
  employee_name: string | null;
}): string {
  const target = item.entity === "empleado" && item.employee_name ? `${ENTITY.empleado} ${item.employee_name}` : ENTITY[item.entity] ?? item.entity;
  const base = `${ACTION[item.action] ?? item.action} ${target}`;
  if (item.action !== "modificar" || item.changed_fields.length === 0) return base;
  const fields = item.changed_fields.map((f) => FIELD_LABELS[f]).filter(Boolean);
  return fields.length ? `${base}: ${fields.join(", ")}` : base;
}
