import type { Metadata } from "next";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { requirePermission } from "@/server/auth/session";
import { dashboardSummary } from "@/server/employees/queries";
import { can } from "@/lib/auth/permissions";
import { daysUntil, formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Resumen" };

function Stat({ label, value, href }: { label: string; value: number; href?: string }) {
  const body = (
    <>
      <p className="text-sm text-zinc-600">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums text-zinc-900">{value}</p>
    </>
  );
  return href ? (
    <Link href={href} className="block rounded-xl border border-zinc-200 bg-white p-5 shadow-sm hover:border-brand-600">
      {body}
    </Link>
  ) : (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">{body}</div>
  );
}

export default async function DashboardPage({ searchParams }: PageProps<"/app">) {
  const session = await requirePermission("employees:read");
  const { aviso } = await searchParams;
  const s = await dashboardSummary(session);

  return (
    <>
      <PageHeader
        title="Resumen"
        description={`Hola, ${session.name}.`}
        actions={can(session, "employees:write") ? <ButtonLink href="/app/empleados/nuevo">Nuevo empleado</ButtonLink> : null}
      />
      {aviso === "sin-permiso" ? (
        <div className="mb-6">
          <Alert tone="warning">No tienes permiso para ver esa página.</Alert>
        </div>
      ) : null}

      {s.total === 0 ? (
        <Card>
          <h2 className="text-lg font-semibold">Empieza dando de alta a tu equipo</h2>
          <p className="mt-1 text-sm text-zinc-600">Todavía no hay empleados registrados en tu empresa.</p>
          {can(session, "employees:write") ? (
            <div className="mt-4">
              <ButtonLink href="/app/empleados/nuevo">Añadir el primer empleado</ButtonLink>
            </div>
          ) : null}
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Activos" value={s.byStatus.activo} href="/app/empleados?estado=activo" />
            <Stat label="De baja" value={s.byStatus.baja} href="/app/empleados?estado=baja" />
            <Stat label="Altas últimos 30 días" value={s.hiredLast30Days} />
            <Stat label="Documentos guardados" value={s.documents} />
          </div>

          <Card>
            <h2 className="text-lg font-semibold">Contratos que terminan en los próximos 30 días</h2>
            {s.endingSoon.length === 0 ? (
              <p className="mt-2 text-sm text-zinc-600">Ninguno.</p>
            ) : (
              <ul className="mt-3 divide-y divide-zinc-100">
                {s.endingSoon.map((e) => {
                  const days = daysUntil(e.end_date);
                  return (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                      <Link href={`/app/empleados/${e.id}`} className="min-w-0 truncate font-medium text-brand-700 hover:underline">
                        {e.first_name} {e.last_name}
                      </Link>
                      <span className="shrink-0 text-sm text-zinc-600">
                        {formatDate(e.end_date)} · {days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
