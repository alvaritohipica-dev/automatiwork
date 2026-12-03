import type { Metadata } from "next";
import { buttonClasses } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { withUserContext } from "@/server/db";
import { requireSuperadmin } from "@/server/auth/session";
import { formatDateTime } from "@/lib/format";
import { setOrganizationStatusAction } from "./actions";

export const metadata: Metadata = { title: "Plataforma" };

type OrgRow = {
  id: string;
  name: string;
  tax_id: string | null;
  status: "active" | "suspended";
  created_at: string;
  member_count: number;
  employee_count: number;
};

export default async function AdminPage() {
  const session = await requireSuperadmin();
  const orgs = await withUserContext(session.userId, (tx) =>
    tx<OrgRow[]>`select id, name, tax_id, status, created_at::text, member_count, employee_count from app.admin_list_organizations()`,
  );

  return (
    <>
      <PageHeader
        title="Empresas"
        description="Como administrador de la plataforma ves las empresas y sus totales, nunca los datos de su personal."
      />
      {orgs.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-600">Todavía no hay empresas.</p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {orgs.map((o) => (
            <li key={o.id}>
              <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {o.name}{" "}
                    {o.status === "suspended" ? (
                      <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 ring-1 ring-red-200">Suspendida</span>
                    ) : null}
                  </p>
                  <p className="text-xs text-zinc-500">
                    {o.tax_id ?? "Sin NIF"} · {o.member_count} {o.member_count === 1 ? "usuario" : "usuarios"} · {o.employee_count}{" "}
                    {o.employee_count === 1 ? "empleado" : "empleados"} · alta {formatDateTime(o.created_at)}
                  </p>
                </div>
                <form action={setOrganizationStatusAction.bind(null, o.id, o.status === "active" ? "suspended" : "active")}>
                  <ConfirmSubmit
                    confirmMessage={
                      o.status === "active"
                        ? `¿Suspender «${o.name}»? Sus usuarios perderán el acceso hasta que la reactives.`
                        : `¿Reactivar «${o.name}»?`
                    }
                    className={buttonClasses(o.status === "active" ? "secondary" : "primary", "sm")}
                  >
                    {o.status === "active" ? "Suspender" : "Reactivar"}
                  </ConfirmSubmit>
                </form>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
