/**
 * Lecturas de datos de personal. Todas pasan por withUserContext: la base de
 * datos solo devuelve filas de la empresa del usuario (RLS).
 */
import "server-only";
import { withUserContext } from "@/server/db";
import type { OrgSession } from "@/server/auth/session";
import { isUuid } from "@/lib/ids";
import type { EmployeeStatus } from "@/lib/employees/schema";

export const PAGE_SIZE = 25;

export type EmployeeListItem = {
  id: string;
  first_name: string;
  last_name: string;
  document_number: string;
  job_title: string | null;
  department: string | null;
  status: EmployeeStatus;
  hire_date: string;
  has_photo: boolean;
};

export type EmployeeListResult = { rows: EmployeeListItem[]; total: number; page: number; pageCount: number };

/** Escapa los comodines de LIKE para buscar el texto tal cual. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function listEmployees(
  session: OrgSession,
  opts: { q?: string; status?: EmployeeStatus | null; page?: number },
): Promise<EmployeeListResult> {
  const q = (opts.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.floor(opts.page ?? 1));
  const status = opts.status ?? null;

  return withUserContext(session.userId, async (tx) => {
    const pattern = q ? `%${escapeLike(q)}%` : null;
    const where = tx`
      where (${status}::text is null or status = ${status})
        and (${pattern}::text is null or search_text like app.normalize_search(${pattern}) escape '\\')`;
    const [{ total }] = await tx<{ total: number }[]>`select count(*)::int as total from public.employees ${where}`;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const current = Math.min(page, pageCount);
    const rows = await tx<EmployeeListItem[]>`
      select id, first_name, last_name, document_number, job_title, department, status,
             to_char(hire_date, 'YYYY-MM-DD') as hire_date, (photo_path is not null) as has_photo
        from public.employees ${where}
       order by last_name, first_name, id
       limit ${PAGE_SIZE} offset ${(current - 1) * PAGE_SIZE}`;
    return { rows, total, page: current, pageCount };
  });
}

export type EmployeeDetail = {
  id: string;
  first_name: string;
  last_name: string;
  document_type: string;
  document_number: string;
  social_security_number: string | null;
  email: string | null;
  phone: string | null;
  birth_date: string | null;
  job_title: string | null;
  department: string | null;
  contract_type: string;
  workday: string;
  hire_date: string;
  end_date: string | null;
  status: EmployeeStatus;
  notes: string | null;
  photo_path: string | null;
  created_at: string;
  updated_at: string;
};

export async function getEmployee(session: OrgSession, id: string): Promise<EmployeeDetail | null> {
  if (!isUuid(id)) return null;
  const [row] = await withUserContext(session.userId, (tx) =>
    tx<EmployeeDetail[]>`
      select id, first_name, last_name, document_type, document_number, social_security_number, email, phone,
             to_char(birth_date, 'YYYY-MM-DD') as birth_date, job_title, department, contract_type, workday,
             to_char(hire_date, 'YYYY-MM-DD') as hire_date, to_char(end_date, 'YYYY-MM-DD') as end_date,
             status, notes, photo_path, created_at::text, updated_at::text
        from public.employees where id = ${id}`,
  );
  return row ?? null;
}

export type DocumentItem = {
  id: string;
  title: string;
  category: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  uploaded_by_name: string | null;
};

export async function listDocuments(session: OrgSession, employeeId: string): Promise<DocumentItem[]> {
  if (!isUuid(employeeId)) return [];
  return withUserContext(session.userId, (tx) =>
    tx<DocumentItem[]>`
      select d.id, d.title, d.category, d.original_name, d.mime_type, d.size_bytes, d.created_at::text,
             p.full_name as uploaded_by_name
        from public.employee_documents d
        left join public.profiles p on p.id = d.created_by
       where d.employee_id = ${employeeId} and d.status = 'disponible'
       order by d.created_at desc`,
  );
}

export type DashboardSummary = {
  total: number;
  byStatus: Record<EmployeeStatus, number>;
  hiredLast30Days: number;
  documents: number;
  endingSoon: { id: string; first_name: string; last_name: string; end_date: string }[];
};

export async function dashboardSummary(session: OrgSession): Promise<DashboardSummary> {
  return withUserContext(session.userId, async (tx) => {
    const counts = await tx<{ status: EmployeeStatus; n: number }[]>`
      select status, count(*)::int as n from public.employees group by status`;
    const [{ hired }] = await tx<{ hired: number }[]>`
      select count(*)::int as hired from public.employees
       where hire_date >= (now() at time zone 'Europe/Madrid')::date - 30`;
    const [{ docs }] = await tx<{ docs: number }[]>`
      select count(*)::int as docs from public.employee_documents where status = 'disponible'`;
    const endingSoon = await tx<{ id: string; first_name: string; last_name: string; end_date: string }[]>`
      select id, first_name, last_name, to_char(end_date, 'YYYY-MM-DD') as end_date
        from public.employees
       where status <> 'finalizado'
         and end_date between (now() at time zone 'Europe/Madrid')::date
                          and (now() at time zone 'Europe/Madrid')::date + 30
       order by end_date, last_name
       limit 10`;
    const byStatus: Record<EmployeeStatus, number> = { activo: 0, baja: 0, finalizado: 0 };
    for (const c of counts) byStatus[c.status] = c.n;
    return {
      total: counts.reduce((s, c) => s + c.n, 0),
      byStatus,
      hiredLast30Days: hired,
      documents: docs,
      endingSoon,
    };
  });
}

export type ActivityItem = {
  id: string;
  entity: "empleado" | "documento" | "empresa";
  entity_id: string;
  action: "crear" | "modificar" | "eliminar";
  changed_fields: string[];
  created_at: string;
  actor_name: string | null;
  employee_name: string | null;
};

export async function recentActivity(session: OrgSession, limit = 20): Promise<ActivityItem[]> {
  return withUserContext(session.userId, (tx) =>
    tx<ActivityItem[]>`
      select a.id::text, a.entity, a.entity_id, a.action, a.changed_fields, a.created_at::text,
             p.full_name as actor_name,
             case when a.entity = 'empleado' then (e.first_name || ' ' || e.last_name) end as employee_name
        from public.audit_log a
        left join public.profiles p on p.id = a.actor_id
        left join public.employees e on a.entity = 'empleado' and e.id = a.entity_id
       order by a.id desc
       limit ${Math.min(Math.max(limit, 1), 100)}`,
  );
}
