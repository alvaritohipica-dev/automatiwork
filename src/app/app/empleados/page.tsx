import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/app/status-badge";
import { requirePermission } from "@/server/auth/session";
import { listEmployees } from "@/server/employees/queries";
import { can } from "@/lib/auth/permissions";
import { EMPLOYEE_STATUSES, type EmployeeStatus } from "@/lib/employees/schema";
import { formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Empleados" };

function first(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

export default async function EmployeesPage({ searchParams }: PageProps<"/app/empleados">) {
  const session = await requirePermission("employees:read");
  const params = await searchParams;
  const q = first(params.q).slice(0, 100);
  const statusParam = first(params.estado);
  const status = EMPLOYEE_STATUSES.some((s) => s.value === statusParam) ? (statusParam as EmployeeStatus) : null;
  const pageParam = Number.parseInt(first(params.pagina), 10);

  const result = await listEmployees(session, { q, status, page: Number.isFinite(pageParam) ? pageParam : 1 });

  const pageHref = (page: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (status) sp.set("estado", status);
    if (page > 1) sp.set("pagina", String(page));
    const s = sp.toString();
    return `/app/empleados${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Empleados"
        description={`${result.total} ${result.total === 1 ? "persona" : "personas"}${q || status ? " con estos filtros" : ""}`}
        actions={can(session, "employees:write") ? <ButtonLink href="/app/empleados/nuevo">Nuevo empleado</ButtonLink> : null}
      />

      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_auto]" role="search">
        <label className="sr-only" htmlFor="q">
          Buscar
        </label>
        <input
          id="q"
          name="q"
          defaultValue={q}
          placeholder="Buscar por nombre, documento, correo, puesto…"
          className="h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
        />
        <label className="sr-only" htmlFor="estado">
          Estado
        </label>
        <select id="estado" name="estado" defaultValue={status ?? ""} className="h-11 rounded-lg border border-zinc-300 bg-white px-3 text-sm">
          <option value="">Todos los estados</option>
          {EMPLOYEE_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses("secondary")}>
            Filtrar
          </button>
          {q || status ? (
            <Link href="/app/empleados" className={buttonClasses("ghost")}>
              Limpiar
            </Link>
          ) : null}
        </div>
      </form>

      {result.rows.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-600">
            {q || status ? "No hay empleados que coincidan con la búsqueda." : "Todavía no hay empleados."}
          </p>
        </Card>
      ) : (
        <>
          {/* Móvil: tarjetas */}
          <ul className="space-y-2 md:hidden">
            {result.rows.map((e) => (
              <li key={e.id}>
                <Link href={`/app/empleados/${e.id}`} className="block rounded-xl border border-zinc-200 bg-white p-4 shadow-sm hover:border-brand-600">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 truncate font-medium text-zinc-900">
                      {e.last_name}, {e.first_name}
                    </p>
                    <StatusBadge status={e.status} />
                  </div>
                  <p className="mt-1 truncate text-sm text-zinc-600">{[e.job_title, e.department].filter(Boolean).join(" · ") || "Sin puesto"}</p>
                </Link>
              </li>
            ))}
          </ul>

          {/* Escritorio: tabla */}
          <div className="hidden overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-zinc-50 text-zinc-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Nombre</th>
                  <th scope="col" className="px-4 py-3 font-medium">Documento</th>
                  <th scope="col" className="px-4 py-3 font-medium">Puesto</th>
                  <th scope="col" className="px-4 py-3 font-medium">Alta</th>
                  <th scope="col" className="px-4 py-3 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {result.rows.map((e) => (
                  <tr key={e.id} className="hover:bg-zinc-50">
                    <td className="px-4 py-3">
                      <Link href={`/app/empleados/${e.id}`} className="font-medium text-brand-700 hover:underline">
                        {e.last_name}, {e.first_name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{e.document_number}</td>
                    <td className="px-4 py-3 text-zinc-700">{[e.job_title, e.department].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="px-4 py-3 tabular-nums text-zinc-700">{formatDate(e.hire_date)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={e.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.pageCount > 1 ? (
            <nav aria-label="Páginas" className="mt-4 flex items-center justify-between gap-2 text-sm">
              {result.page > 1 ? (
                <Link href={pageHref(result.page - 1)} className={buttonClasses("secondary", "sm")}>
                  ← Anterior
                </Link>
              ) : (
                <span />
              )}
              <span className="text-zinc-600">
                Página {result.page} de {result.pageCount}
              </span>
              {result.page < result.pageCount ? (
                <Link href={pageHref(result.page + 1)} className={buttonClasses("secondary", "sm")}>
                  Siguiente →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      )}
    </>
  );
}
