"use server";

import { redirect } from "next/navigation";
import { withUserContext } from "@/server/db";
import { requireSession } from "@/server/auth/session";
import { type FormState } from "@/lib/forms";
import { mapDbError } from "@/lib/db-errors";
import { fieldErrors, formToObject } from "@/lib/validation/auth";
import { organizationSchema } from "@/lib/validation/organization";

export async function createOrganizationAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireSession();
  if (session.membership !== "none") redirect("/app");
  const raw = formToObject(form);
  const parsed = organizationSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values: raw };

  try {
    await withUserContext(session.userId, (tx) =>
      tx`select app.register_organization(${parsed.data.name}, ${parsed.data.taxId})`,
    );
  } catch (error) {
    const mapped = mapDbError(error);
    if (mapped.message === "Tu cuenta ya pertenece a una empresa.") redirect("/app");
    return { status: "error", message: mapped.message, errors: mapped.field ? { [mapped.field]: mapped.message } : undefined, values: raw };
  }
  redirect("/app");
}
