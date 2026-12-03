"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/alert";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { createOrganizationAction } from "./actions";

export function CreateOrganizationForm() {
  const [state, action] = useActionState(createOrganizationAction, initialFormState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <TextField label="Nombre de la empresa" name="name" required defaultValue={state.values?.name} error={state.errors?.name} autoComplete="organization" />
      <TextField label="NIF / CIF" name="taxId" defaultValue={state.values?.taxId} error={state.errors?.taxId} hint="Opcional. Ej.: B12345674" autoComplete="off" />
      <SubmitButton className="w-full" pendingLabel="Creando…">
        Crear empresa
      </SubmitButton>
    </form>
  );
}
