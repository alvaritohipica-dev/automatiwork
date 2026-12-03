import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { requirePermission } from "@/server/auth/session";
import { createEmployeeAction } from "../actions";
import { EmployeeForm } from "../employee-form";

export const metadata: Metadata = { title: "Nuevo empleado" };

export default async function NewEmployeePage() {
  await requirePermission("employees:write");
  return (
    <>
      <PageHeader title="Nuevo empleado" description="Los campos con * son obligatorios." />
      <Card>
        <EmployeeForm action={createEmployeeAction} submitLabel="Dar de alta" cancelHref="/app/empleados" />
      </Card>
    </>
  );
}
