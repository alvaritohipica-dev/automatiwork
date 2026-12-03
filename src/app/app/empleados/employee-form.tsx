"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/alert";
import { buttonClasses } from "@/components/ui/button";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState, type FormState } from "@/lib/forms";
import { CONTRACT_TYPES, DOCUMENT_TYPES, EMPLOYEE_STATUSES, WORKDAYS } from "@/lib/employees/schema";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;

export function EmployeeForm({
  action,
  initialValues,
  submitLabel,
  cancelHref,
}: {
  action: Action;
  initialValues?: Record<string, string>;
  submitLabel: string;
  cancelHref: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const v = state.values ?? initialValues ?? {};
  const e = state.errors ?? {};
  // `key` fuerza a React a volver a pintar los valores tras un error.
  const key = JSON.stringify(state.values ?? {});

  return (
    <form action={formAction} className="space-y-8" noValidate key={key}>
      <FormMessage status={state.status} message={state.message} />

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-zinc-900">Datos personales</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Nombre" name="firstName" required defaultValue={v.firstName} error={e.firstName} autoComplete="off" />
          <TextField label="Apellidos" name="lastName" required defaultValue={v.lastName} error={e.lastName} autoComplete="off" />
          <SelectField label="Tipo de documento" name="documentType" required defaultValue={v.documentType || "dni"} error={e.documentType} options={DOCUMENT_TYPES} />
          <TextField label="Número de documento" name="documentNumber" required defaultValue={v.documentNumber} error={e.documentNumber} hint="Con la letra. Ej.: 12345678Z" autoComplete="off" />
          <TextField label="Nº de la Seguridad Social" name="socialSecurityNumber" defaultValue={v.socialSecurityNumber} error={e.socialSecurityNumber} hint="12 cifras" inputMode="numeric" autoComplete="off" />
          <TextField label="Fecha de nacimiento" name="birthDate" type="date" defaultValue={v.birthDate} error={e.birthDate} />
          <TextField label="Correo electrónico" name="email" type="email" defaultValue={v.email} error={e.email} autoComplete="off" />
          <TextField label="Teléfono" name="phone" type="tel" defaultValue={v.phone} error={e.phone} autoComplete="off" />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold text-zinc-900">Puesto y contrato</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Puesto" name="jobTitle" defaultValue={v.jobTitle} error={e.jobTitle} />
          <TextField label="Departamento" name="department" defaultValue={v.department} error={e.department} />
          <SelectField label="Tipo de contrato" name="contractType" required defaultValue={v.contractType || "indefinido"} error={e.contractType} options={CONTRACT_TYPES} />
          <SelectField label="Jornada" name="workday" required defaultValue={v.workday || "completa"} error={e.workday} options={WORKDAYS} />
          <TextField label="Fecha de alta" name="hireDate" type="date" required defaultValue={v.hireDate} error={e.hireDate} />
          <TextField label="Fecha de fin" name="endDate" type="date" defaultValue={v.endDate} error={e.endDate} hint="Solo si el contrato tiene fin o ya terminó." />
          <SelectField label="Estado" name="status" required defaultValue={v.status || "activo"} error={e.status} options={EMPLOYEE_STATUSES} />
        </div>
        <TextAreaField label="Notas internas" name="notes" defaultValue={v.notes} error={e.notes} hint="Máximo 2000 caracteres. No escribas datos de salud aquí: usa un documento de categoría «Médico»." maxLength={2000} />
      </fieldset>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href={cancelHref} className={buttonClasses("secondary")}>
          Cancelar
        </Link>
        <SubmitButton pendingLabel="Guardando…">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
