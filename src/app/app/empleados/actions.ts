"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/server/auth/session";
import { deleteDocument, removePhoto, uploadDocument, uploadPhoto } from "@/server/employees/files";
import { createEmployee, deleteEmployee, updateEmployee } from "@/server/employees/mutations";
import { type FormState } from "@/lib/forms";
import { employeeFormSchema, toEmployeeRow } from "@/lib/employees/schema";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import { isUuid } from "@/lib/ids";

function parseEmployee(form: FormData) {
  const raw = formToObject(form);
  const parsed = employeeFormSchema.safeParse(raw);
  return { raw, parsed };
}

export async function createEmployeeAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requirePermission("employees:write");
  const { raw, parsed } = parseEmployee(form);
  if (!parsed.success) {
    return { status: "error", message: "Revisa los campos marcados.", errors: fieldErrors(parsed.error), values: raw };
  }
  const result = await createEmployee(session, toEmployeeRow(parsed.data));
  if (!result.ok) {
    return { status: "error", message: result.error, errors: result.field ? { [result.field]: result.error } : undefined, values: raw };
  }
  redirect(`/app/empleados/${result.value}?aviso=creado`);
}

export async function updateEmployeeAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const session = await requirePermission("employees:write");
  const { raw, parsed } = parseEmployee(form);
  if (!parsed.success) {
    return { status: "error", message: "Revisa los campos marcados.", errors: fieldErrors(parsed.error), values: raw };
  }
  const result = await updateEmployee(session, id, toEmployeeRow(parsed.data));
  if (!result.ok) {
    return { status: "error", message: result.error, errors: result.field ? { [result.field]: result.error } : undefined, values: raw };
  }
  redirect(`/app/empleados/${id}?aviso=guardado`);
}

export async function deleteEmployeeAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const session = await requirePermission("employees:write");
  if (form.get("confirm") !== "ELIMINAR") {
    return { status: "error", message: "Escribe ELIMINAR en mayúsculas para confirmar." };
  }
  const result = await deleteEmployee(session, id);
  if (!result.ok) return { status: "error", message: result.error };
  redirect("/app/empleados?aviso=eliminado");
}

export async function uploadDocumentAction(employeeId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const session = await requirePermission("documents:write");
  const file = form.get("file");
  const result = await uploadDocument(session, {
    employeeId,
    title: String(form.get("title") ?? ""),
    category: String(form.get("category") ?? ""),
    file: file instanceof File ? file : null,
  });
  if (!result.ok) {
    return {
      status: "error",
      message: result.error,
      errors: result.field ? { [result.field]: result.error } : undefined,
      values: { title: String(form.get("title") ?? ""), category: String(form.get("category") ?? "") },
    };
  }
  revalidatePath(`/app/empleados/${employeeId}`);
  return { status: "success", message: "Documento guardado." };
}

export async function deleteDocumentAction(employeeId: string, documentId: string): Promise<void> {
  const session = await requirePermission("documents:write");
  const result = await deleteDocument(session, { employeeId, documentId });
  if (!isUuid(employeeId)) redirect("/app/empleados");
  redirect(`/app/empleados/${employeeId}?aviso=${result.ok ? "documento-borrado" : "error-documento"}`);
}

export async function uploadPhotoAction(employeeId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const session = await requirePermission("employees:write");
  const file = form.get("photo");
  const result = await uploadPhoto(session, { employeeId, file: file instanceof File ? file : null });
  if (!result.ok) return { status: "error", message: result.error };
  revalidatePath(`/app/empleados/${employeeId}`);
  return { status: "success", message: "Foto actualizada." };
}

export async function removePhotoAction(employeeId: string): Promise<void> {
  const session = await requirePermission("employees:write");
  await removePhoto(session, employeeId);
  if (!isUuid(employeeId)) redirect("/app/empleados");
  redirect(`/app/empleados/${employeeId}?aviso=foto-quitada`);
}
