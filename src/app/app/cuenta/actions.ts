"use server";

import { revalidatePath } from "next/cache";
import { withUserContext } from "@/server/db";
import { requireSession } from "@/server/auth/session";
import { type FormState } from "@/lib/forms";
import { nameSchema } from "@/lib/validation/auth";

export async function updateProfileAction(_prev: FormState, form: FormData): Promise<FormState> {
  const session = await requireSession();
  const parsed = nameSchema.safeParse(form.get("name"));
  if (!parsed.success) return { status: "error", errors: { name: parsed.error.issues[0].message } };
  await withUserContext(session.userId, (tx) =>
    tx`update public.profiles set full_name = ${parsed.data} where id = ${session.userId}`,
  );
  revalidatePath("/app", "layout");
  return { status: "success", message: "Nombre guardado.", values: { name: parsed.data } };
}
