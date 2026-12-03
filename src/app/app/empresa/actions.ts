"use server";

import { revalidatePath } from "next/cache";
import { withUserContext } from "@/server/db";
import { requirePermission } from "@/server/auth/session";
import { type FormState } from "@/lib/forms";
import { mapDbError } from "@/lib/db-errors";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import { organizationSchema } from "@/lib/validation/organization";

export async function updateOrganizationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requirePermission("organization:edit");
  const raw = formToObject(form);
  const parsed = organizationSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  try {
    // El id sale de la sesión; la política RLS vuelve a comprobar que es la suya y que es gerente.
    const result = await withUserContext(session.userId, (tx) =>
      tx`update public.organizations set name = ${parsed.data.name}, tax_id = ${parsed.data.taxId} where id = ${session.org.id}`,
    );
    if (result.count !== 1) return { status: "error", message: "No tienes permiso para hacer esto.", values: raw };
  } catch (error) {
    const mapped = mapDbError(error);
    return { status: "error", message: mapped.message, errors: mapped.field ? { [mapped.field]: mapped.message } : undefined, values: raw };
  }
  revalidatePath("/app", "layout");
  return { status: "success", message: "Datos de la empresa guardados.", values: raw };
}
