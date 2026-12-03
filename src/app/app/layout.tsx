import { AppHeader } from "@/components/app/app-header";
import { requireOrgSession } from "@/server/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireOrgSession();
  return (
    <div className="min-h-screen">
      <AppHeader
        title={session.org.name}
        subtitle={`${session.name} (${ROLE_LABELS[session.org.role]})`}
        items={[
          { href: "/app", label: "Resumen" },
          { href: "/app/empleados", label: "Empleados" },
          { href: "/app/empresa", label: "Empresa" },
          { href: "/app/cuenta", label: "Mi cuenta" },
        ]}
        extraLink={session.platformRole === "superadmin" ? { href: "/admin", label: "Plataforma" } : undefined}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
