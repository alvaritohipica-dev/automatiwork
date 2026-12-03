"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/alert";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { updateOrganizationAction } from "./actions";

export function OrganizationForm({ name, taxId }: { name: string; taxId: string }) {
  const [state, action] = useActionState(updateOrganizationAction, initialFormState);
  const v = state.values ?? { name, taxId };
  return (
    <form action={action} className="space-y-4 sm:max-w-md" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <TextField label="Nombre de la empresa" name="name" required defaultValue={v.name} error={state.errors?.name} />
      <TextField label="NIF / CIF" name="taxId" defaultValue={v.taxId} error={state.errors?.taxId} hint="Opcional." />
      <SubmitButton pendingLabel="Guardando…">Guardar</SubmitButton>
    </form>
  );
}
