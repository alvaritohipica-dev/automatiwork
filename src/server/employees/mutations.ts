/**
 * Altas, cambios y bajas de empleados. La empresa NUNCA viene del formulario:
 * la pone la base de datos a partir de la sesión (app.current_org_id()).
 */
import "server-only";
import { withUserContext } from "@/server/db";
import type { OrgSession } from "@/server/auth/session";
import { storage } from "@/server/storage";
import { can } from "@/lib/auth/permissions";
import { mapDbError } from "@/lib/db-errors";
import type { EmployeeRow } from "@/lib/employees/schema";
import { isUuid } from "@/lib/ids";

export type MutationResult<T = undefined> =
  | { ok: true; value: T }
  | { ok: false; error: string; field?: string };

const NO_PERMISSION = { ok: false as const, error: "No tienes permiso para hacer esto." };

export async function createEmployee(session: OrgSession, row: EmployeeRow): Promise<MutationResult<string>> {
  if (!can(session, "employees:write")) return NO_PERMISSION;
  try {
    const [created] = await withUserContext(session.userId, (tx) =>
      tx<{ id: string }[]>`insert into public.employees ${tx(row)} returning id`,
    );
    return { ok: true, value: created.id };
  } catch (error) {
    const mapped = mapDbError(error);
    return { ok: false, error: mapped.message, field: mapped.field };
  }
}

export async function updateEmployee(session: OrgSession, id: string, row: EmployeeRow): Promise<MutationResult> {
  if (!can(session, "employees:write")) return NO_PERMISSION;
  if (!isUuid(id)) return { ok: false, error: "Empleado no válido." };
  try {
    const result = await withUserContext(session.userId, (tx) =>
      tx`update public.employees set ${tx(row)} where id = ${id}`,
    );
    if (result.count !== 1) return { ok: false, error: "El empleado no existe o no tienes permiso." };
    return { ok: true, value: undefined };
  } catch (error) {
    const mapped = mapDbError(error);
    return { ok: false, error: mapped.message, field: mapped.field };
  }
}

export async function deleteEmployee(session: OrgSession, id: string): Promise<MutationResult> {
  if (!can(session, "employees:write")) return NO_PERMISSION;
  if (!isUuid(id)) return { ok: false, error: "Empleado no válido." };
  let photoPath: string | null = null;
  try {
    const [row] = await withUserContext(session.userId, (tx) =>
      tx<{ photo_path: string | null }[]>`delete from public.employees where id = ${id} returning photo_path`,
    );
    if (!row) return { ok: false, error: "El empleado no existe o no tienes permiso." };
    photoPath = row.photo_path;
  } catch (error) {
    return { ok: false, error: mapDbError(error).message };
  }
  if (photoPath) await storage().remove(photoPath).catch(() => {});
  return { ok: true, value: undefined };
}
