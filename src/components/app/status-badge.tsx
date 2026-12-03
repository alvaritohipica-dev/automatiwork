import { EMPLOYEE_STATUSES, labelOf, type EmployeeStatus } from "@/lib/employees/schema";

const STYLES: Record<EmployeeStatus, string> = {
  activo: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  baja: "bg-amber-50 text-amber-800 ring-amber-200",
  finalizado: "bg-zinc-100 text-zinc-700 ring-zinc-200",
};

export function StatusBadge({ status }: { status: EmployeeStatus }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STYLES[status]}`}>
      {labelOf(EMPLOYEE_STATUSES, status)}
    </span>
  );
}
