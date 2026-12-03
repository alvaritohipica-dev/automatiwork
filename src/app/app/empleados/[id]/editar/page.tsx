import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/card";
import { requirePermission } from "@/server/auth/session";
import { getEmployee } from "@/server/employees/queries";
import { toFormValues } from "@/lib/employees/schema";
import { updateEmployeeAction } from "../../actions";
import { EmployeeForm } from "../../employee-form";
import { DeleteEmployeeForm } from "./delete-employee-form";

export const metadata: Metadata = { title: "Editar empleado" };

export default async function EditEmployeePage({ params }: PageProps<"/app/empleados/[id]/editar">) {
  const session = await requirePermission("employees:write");
  const { id } = await params;
  const employee = await getEmployee(session, id);
  if (!employee) notFound();

  return (
    <>
      <PageHeader title={`Editar: ${employee.first_name} ${employee.last_name}`} description="Los campos con * son obligatorios." />
      <Card>
        <EmployeeForm
          action={updateEmployeeAction.bind(null, employee.id)}
          initialValues={toFormValues(employee)}
          submitLabel="Guardar cambios"
          cancelHref={`/app/empleados/${employee.id}`}
        />
      </Card>
      <Card className="mt-6 border-red-200">
        <h2 className="text-base font-semibold text-red-800">Eliminar empleado</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Borra la ficha y su foto. No se puede deshacer. Si tiene documentos, bórralos antes. Si la persona solo ha dejado la empresa,
          es mejor cambiar el estado a «Contrato finalizado».
        </p>
        <div className="mt-4">
          <DeleteEmployeeForm employeeId={employee.id} />
        </div>
      </Card>
    </>
  );
}
