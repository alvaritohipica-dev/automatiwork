"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/alert";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { deleteEmployeeAction } from "../../actions";

export function DeleteEmployeeForm({ employeeId }: { employeeId: string }) {
  const [state, action] = useActionState(deleteEmployeeAction.bind(null, employeeId), initialFormState);
  return (
    <form action={action} className="space-y-3 sm:max-w-sm">
      <FormMessage status={state.status} message={state.message} />
      <TextField label="Escribe ELIMINAR para confirmar" name="confirm" autoComplete="off" required />
      <SubmitButton variant="danger" pendingLabel="Eliminando…">
        Eliminar definitivamente
      </SubmitButton>
    </form>
  );
}
