import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Card, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/app/status-badge";
import { requirePermission } from "@/server/auth/session";
import { getEmployee, listDocuments } from "@/server/employees/queries";
import { can } from "@/lib/auth/permissions";
import { CONTRACT_TYPES, DOCUMENT_TYPES, labelOf, WORKDAYS } from "@/lib/employees/schema";
import { DOCUMENT_CATEGORIES, formatBytes } from "@/lib/files/rules";
import { formatDate, formatDateTime } from "@/lib/format";
import { deleteDocumentAction, removePhotoAction } from "../actions";
import { DocumentUploadForm } from "./document-upload-form";
import { PhotoForm } from "./photo-form";

export const metadata: Metadata = { title: "Ficha de empleado" };

const NOTICES: Record<string, { tone: "success" | "error"; text: string }> = {
  creado: { tone: "success", text: "Empleado dado de alta." },
  guardado: { tone: "success", text: "Cambios guardados." },
  "documento-borrado": { tone: "success", text: "Documento borrado." },
  "error-documento": { tone: "error", text: "No se pudo borrar el documento." },
  "foto-quitada": { tone: "success", text: "Foto quitada." },
};

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-zinc-900">{value || "—"}</dd>
    </div>
  );
}

export default async function EmployeePage({ params, searchParams }: PageProps<"/app/empleados/[id]">) {
  const session = await requirePermission("employees:read");
  const { id } = await params;
  const { aviso } = await searchParams;
  const employee = await getEmployee(session, id);
  if (!employee) notFound();
  const documents = can(session, "documents:read") ? await listDocuments(session, employee.id) : [];
  const canWrite = can(session, "employees:write");
  const canDocs = can(session, "documents:write");
  const notice = typeof aviso === "string" ? NOTICES[aviso] : undefined;
  const fullName = `${employee.first_name} ${employee.last_name}`;

  return (
    <>
      <div className="mb-4">
        <Link href="/app/empleados" className="text-sm font-medium text-brand-700 hover:underline">
          ← Volver a empleados
        </Link>
      </div>
      <PageHeader
        title={fullName}
        description={[employee.job_title, employee.department].filter(Boolean).join(" · ") || undefined}
        actions={canWrite ? <ButtonLink href={`/app/empleados/${employee.id}/editar`} variant="secondary">Editar</ButtonLink> : null}
      />
      {notice ? (
        <div className="mb-6">
          <Alert tone={notice.tone}>{notice.text}</Alert>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <Card className="h-fit">
          <div className="flex flex-col items-center text-center">
            {employee.photo_path ? (
              // eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por nuestra ruta, sin optimizador
              <img
                src={`/app/empleados/${employee.id}/foto?v=${encodeURIComponent(employee.updated_at)}`}
                alt={`Foto de ${fullName}`}
                className="size-32 rounded-full object-cover ring-1 ring-zinc-200"
              />
            ) : (
              <div className="flex size-32 items-center justify-center rounded-full bg-brand-50 text-3xl font-semibold text-brand-700" aria-hidden>
                {(employee.first_name[0] ?? "").toUpperCase()}
                {(employee.last_name[0] ?? "").toUpperCase()}
              </div>
            )}
            <div className="mt-3">
              <StatusBadge status={employee.status} />
            </div>
          </div>
          {canWrite ? (
            <div className="mt-5 space-y-3 border-t border-zinc-100 pt-4">
              <PhotoForm employeeId={employee.id} />
              {employee.photo_path ? (
                <form action={removePhotoAction.bind(null, employee.id)}>
                  <ConfirmSubmit confirmMessage="¿Quitar la foto?" className={buttonClasses("ghost", "sm", "w-full")}>
                    Quitar foto
                  </ConfirmSubmit>
                </form>
              ) : null}
            </div>
          ) : null}
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 text-base font-semibold">Datos personales</h2>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Item label={labelOf(DOCUMENT_TYPES, employee.document_type)} value={<span className="font-mono">{employee.document_number}</span>} />
              <Item label="Nº Seguridad Social" value={employee.social_security_number} />
              <Item label="Fecha de nacimiento" value={formatDate(employee.birth_date)} />
              <Item label="Correo" value={employee.email} />
              <Item label="Teléfono" value={employee.phone} />
            </dl>
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-semibold">Puesto y contrato</h2>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Item label="Puesto" value={employee.job_title} />
              <Item label="Departamento" value={employee.department} />
              <Item label="Contrato" value={labelOf(CONTRACT_TYPES, employee.contract_type)} />
              <Item label="Jornada" value={labelOf(WORKDAYS, employee.workday)} />
              <Item label="Fecha de alta" value={formatDate(employee.hire_date)} />
              <Item label="Fecha de fin" value={formatDate(employee.end_date)} />
            </dl>
            {employee.notes ? (
              <div className="mt-4 border-t border-zinc-100 pt-4">
                <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500">Notas internas</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-800">{employee.notes}</p>
              </div>
            ) : null}
            <p className="mt-4 text-xs text-zinc-500">Última modificación: {formatDateTime(employee.updated_at)}</p>
          </Card>

          <Card>
            <h2 className="mb-4 text-base font-semibold">Documentos</h2>
            {documents.length === 0 ? (
              <p className="text-sm text-zinc-600">No hay documentos.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {documents.map((d) => (
                  <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-zinc-900">{d.title}</p>
                      <p className="truncate text-xs text-zinc-500">
                        {labelOf(DOCUMENT_CATEGORIES, d.category)} · {d.original_name} · {formatBytes(d.size_bytes)} · {formatDateTime(d.created_at)}
                        {d.uploaded_by_name ? ` · ${d.uploaded_by_name}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <a href={`/app/empleados/${employee.id}/documentos/${d.id}`} className={buttonClasses("secondary", "sm")}>
                        Descargar
                      </a>
                      {canDocs ? (
                        <form action={deleteDocumentAction.bind(null, employee.id, d.id)}>
                          <ConfirmSubmit
                            confirmMessage={`¿Borrar «${d.title}»? No se puede deshacer.`}
                            className={buttonClasses("ghost", "sm", "text-red-700")}
                            aria-label={`Borrar ${d.title}`}
                          >
                            Borrar
                          </ConfirmSubmit>
                        </form>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {canDocs ? (
              <div className="mt-5 border-t border-zinc-100 pt-5">
                <h3 className="mb-3 text-sm font-semibold">Subir documento</h3>
                <DocumentUploadForm employeeId={employee.id} />
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}
