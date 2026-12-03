/**
 * Permisos de la aplicación (lógica pura, sin base de datos).
 * La base de datos aplica las MISMAS reglas con RLS: esto es la primera capa,
 * para mostrar u ocultar botones y cortar antes de llegar a la base.
 */

export type OrgRole = "gerente";
export type PlatformRole = "superadmin";
export type MembershipState = "none" | "active" | "suspended";

export type AppSession = {
  userId: string;
  email: string;
  name: string;
  platformRole: PlatformRole | null;
  membership: MembershipState;
  org: { id: string; name: string; taxId: string | null; role: OrgRole } | null;
};

export type Permission =
  | "employees:read"
  | "employees:write"
  | "documents:read"
  | "documents:write"
  | "organization:edit"
  | "audit:read"
  | "platform:admin";

const ROLE_PERMISSIONS: Record<OrgRole, readonly Permission[]> = {
  gerente: [
    "employees:read",
    "employees:write",
    "documents:read",
    "documents:write",
    "organization:edit",
    "audit:read",
  ],
};

export function can(session: AppSession | null, permission: Permission): boolean {
  if (!session) return false;
  if (permission === "platform:admin") return session.platformRole === "superadmin";
  if (session.membership !== "active" || !session.org) return false;
  return ROLE_PERMISSIONS[session.org.role]?.includes(permission) ?? false;
}

export const ROLE_LABELS: Record<OrgRole, string> = { gerente: "Gerente" };
