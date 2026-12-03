import { AppHeader } from "@/components/app/app-header";
import { requireSuperadmin } from "@/server/auth/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSuperadmin();
  return (
    <div className="min-h-screen">
      <AppHeader
        title="Panel de plataforma"
        subtitle={session.name}
        items={[
          { href: "/admin", label: "Empresas" },
          { href: "/admin/cuenta", label: "Mi cuenta" },
        ]}
        extraLink={session.membership === "active" ? { href: "/app", label: "Mi empresa" } : undefined}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
