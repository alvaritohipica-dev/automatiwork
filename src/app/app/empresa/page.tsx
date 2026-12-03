import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { requireOrgSession } from "@/server/auth/session";
import { recentActivity } from "@/server/employees/queries";
import { can, ROLE_LABELS } from "@/lib/auth/permissions";
import { describeActivity } from "@/lib/audit-labels";
import { formatDateTime } from "@/lib/format";
import { OrganizationForm } from "./organization-form";

export const metadata: Metadata = { title: "Empresa" };

export default async function OrganizationPage() {
  const session = await requireOrgSession();
  const canEdit = can(session, "organization:edit");
  const activity = can(session, "audit:read") ? await recentActivity(session, 50) : [];

  return (
    <>
      <PageHeader title="Empresa" description={`Tu papel: ${ROLE_LABELS[session.org.role]}`} />
      <div className="space-y-6">
        <Card>
          <h2 className="mb-4 text-base font-semibold">Datos de la empresa</h2>
          {canEdit ? (
            <OrganizationForm name={session.org.name} taxId={session.org.taxId ?? ""} />
          ) : (
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-zinc-500">Nombre</dt>
                <dd>{session.org.name}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">NIF / CIF</dt>
                <dd>{session.org.taxId ?? "—"}</dd>
              </div>
            </dl>
          )}
        </Card>

        {can(session, "audit:read") ? (
          <Card>
            <h2 className="text-base font-semibold">Actividad reciente</h2>
            <p className="mt-1 text-xs text-zinc-500">Últimos 50 movimientos. Este registro no se puede modificar ni borrar.</p>
            {activity.length === 0 ? (
              <p className="mt-3 text-sm text-zinc-600">Sin actividad todavía.</p>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-100">
                {activity.map((a) => (
                  <li key={a.id} className="flex flex-col gap-0.5 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <span className="text-sm text-zinc-800">{describeActivity(a)}</span>
                    <span className="shrink-0 text-xs text-zinc-500">
                      {formatDateTime(a.created_at)}
                      {a.actor_name ? ` · ${a.actor_name}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ) : null}
      </div>
    </>
  );
}
