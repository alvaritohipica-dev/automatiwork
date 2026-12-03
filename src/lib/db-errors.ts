/**
 * Traduce errores de PostgreSQL a mensajes para el usuario, por NOMBRE de
 * restricción. Nunca se muestra el texto original de la base de datos.
 *
 * El driver `postgres` entrega: code (SQLSTATE), constraint_name y message.
 */

export type DbErrorLike = { code?: string; constraint_name?: string; message?: string };

export type MappedDbError = {
  /** Campo del formulario al que pertenece el error, si aplica. */
  field?: string;
  message: string;
};

const BY_CONSTRAINT: Record<string, MappedDbError> = {
  organizations_name_check: { field: "name", message: "El nombre de la empresa debe tener entre 2 y 120 caracteres." },
  organizations_tax_id_check: { field: "taxId", message: "El NIF/CIF no tiene un formato válido." },
  organizations_status_check: { message: "Estado de empresa no válido." },
  organizations_tax_id_key: { field: "taxId", message: "Ya hay una empresa registrada con ese NIF/CIF." },

  employees_document_unique: { field: "documentNumber", message: "Ya hay un empleado con ese documento en tu empresa." },
  employees_document_number_check: { field: "documentNumber", message: "El número de documento no es válido." },
  employees_document_type_check: { field: "documentType", message: "Tipo de documento no válido." },
  employees_first_name_check: { field: "firstName", message: "El nombre debe tener entre 1 y 80 caracteres." },
  employees_last_name_check: { field: "lastName", message: "Los apellidos deben tener entre 1 y 120 caracteres." },
  employees_ssn_check: { field: "socialSecurityNumber", message: "El número de la Seguridad Social debe tener 12 cifras." },
  employees_email_check: { field: "email", message: "El correo no tiene un formato válido." },
  employees_phone_check: { field: "phone", message: "El teléfono no tiene un formato válido." },
  employees_job_title_check: { field: "jobTitle", message: "El puesto es demasiado largo." },
  employees_department_check: { field: "department", message: "El departamento es demasiado largo." },
  employees_contract_type_check: { field: "contractType", message: "Tipo de contrato no válido." },
  employees_workday_check: { field: "workday", message: "Tipo de jornada no válido." },
  employees_status_check: { field: "status", message: "Estado no válido." },
  employees_dates_check: { field: "endDate", message: "La fecha de fin no puede ser anterior a la de alta." },
  employees_birth_date_check: { field: "birthDate", message: "La fecha de nacimiento no es válida." },
  employees_notes_check: { field: "notes", message: "Las notas son demasiado largas (máximo 2000 caracteres)." },
  employees_photo_path_check: { message: "No se pudo guardar la foto." },

  employee_documents_employee_fk: { message: "Este empleado tiene documentos. Bórralos antes de eliminar al empleado." },
  employee_documents_category_check: { field: "category", message: "Categoría no válida." },
  employee_documents_title_check: { field: "title", message: "El título debe tener entre 1 y 150 caracteres." },
  employee_documents_original_name_check: { field: "file", message: "El nombre del archivo es demasiado largo (máximo 255 caracteres)." },
  employee_documents_mime_check: { field: "file", message: "Tipo de archivo no permitido." },
  employee_documents_size_check: { field: "file", message: "El archivo supera el tamaño máximo (4 MB)." },
};

const BY_MESSAGE: Record<string, MappedDbError> = {
  already_member: { message: "Tu cuenta ya pertenece a una empresa." },
  account_not_ready: { message: "Tu cuenta aún no está confirmada." },
  forbidden: { message: "No tienes permiso para hacer esto." },
  not_found: { message: "No se ha encontrado." },
};

export function isDbError(error: unknown): error is DbErrorLike {
  return typeof error === "object" && error !== null && "code" in error && typeof (error as DbErrorLike).code === "string";
}

export function mapDbError(error: unknown): MappedDbError {
  if (isDbError(error)) {
    if (error.constraint_name && BY_CONSTRAINT[error.constraint_name]) return BY_CONSTRAINT[error.constraint_name];
    if (error.message && BY_MESSAGE[error.message]) return BY_MESSAGE[error.message];
    if (error.code === "42501") return BY_MESSAGE.forbidden;
  }
  return { message: "No se ha podido guardar. Revisa los datos e inténtalo de nuevo." };
}
