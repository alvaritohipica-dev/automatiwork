"use server";

import { revalidatePath } from "next/cache";
import { withUserContext } from "@/server/db";
import { requireSuperadmin } from "@/server/auth/session";
import { isUuid } from "@/lib/ids";

export async function setOrganizationStatusAction(orgId: string, status: "active" | "suspended"): Promise<void> {
  const session = await requireSuperadmin();
  if (!isUuid(orgId) || (status !== "active" && status !== "suspended")) return;
  // La función de base de datos vuelve a comprobar que quien llama es superadmin.
  await withUserContext(session.userId, (tx) => tx`select app.admin_set_organization_status(${orgId}, ${status})`);
  revalidatePath("/admin");
}
