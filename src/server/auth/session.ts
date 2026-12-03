/**
 * getSession(): la ÚNICA puerta para saber quién hace la petición.
 * El resto de la aplicación no habla con Better Auth directamente.
 *
 * Devuelve null si no hay sesión válida, el correo no está confirmado o la
 * cuenta está suspendida. Se calcula una sola vez por petición.
 */
import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { withUserContext } from "@/server/db";
import { can, type AppSession, type MembershipState, type OrgRole, type Permission } from "@/lib/auth/permissions";
import { getAuth } from "./index";

export const getSession = cache(async (): Promise<AppSession | null> => {
  // Leer las cabeceras primero: marca la página como "por petición" (nunca
  // se pre-genera ni se comparte entre usuarios).
  const requestHeaders = await headers();
  const auth = await getAuth();
  const result = await auth.api.getSession({ headers: requestHeaders });
  if (!result?.user || !result.user.emailVerified) return null;
  const { user } = result;

  const data = await withUserContext(user.id, async (tx) => {
    const [profile] = await tx<{ full_name: string; platform_role: "superadmin" | null; status: string }[]>`
      select full_name, platform_role, status from public.profiles where id = ${user.id}`;
    const [state] = await tx<{ state: MembershipState }[]>`select app.my_membership_state() as state`;
    const [org] = await tx<{ id: string; name: string; tax_id: string | null; role: OrgRole }[]>`
      select o.id, o.name, o.tax_id, app.current_org_role() as role
        from public.organizations o
       where o.id = app.current_org_id()`;
    return { profile, state: state?.state ?? "none", org };
  });

  if (!data.profile || data.profile.status !== "active") return null;

  return {
    userId: user.id,
    email: user.email,
    name: data.profile.full_name,
    platformRole: data.profile.platform_role,
    membership: data.state,
    org: data.org ? { id: data.org.id, name: data.org.name, taxId: data.org.tax_id, role: data.org.role } : null,
  };
});

/** Exige sesión; si no hay, lleva a la página de acceso. */
export async function requireSession(): Promise<AppSession> {
  const session = await getSession();
  if (!session) redirect("/entrar");
  return session;
}

export type OrgSession = AppSession & { org: NonNullable<AppSession["org"]> };

/** Exige sesión con empresa activa; si no, lleva a la pantalla que toca. */
export async function requireOrgSession(): Promise<OrgSession> {
  const session = await requireSession();
  if (session.membership === "none") redirect(session.platformRole === "superadmin" ? "/admin" : "/crear-empresa");
  if (session.membership === "suspended" || !session.org) redirect("/empresa-suspendida");
  return session as OrgSession;
}

/** Exige un permiso concreto dentro de la empresa. */
export async function requirePermission(permission: Permission): Promise<OrgSession> {
  const session = await requireOrgSession();
  if (!can(session, permission)) redirect("/app?aviso=sin-permiso");
  return session;
}

export async function requireSuperadmin(): Promise<AppSession> {
  const session = await requireSession();
  if (!can(session, "platform:admin")) redirect("/app");
  return session;
}
