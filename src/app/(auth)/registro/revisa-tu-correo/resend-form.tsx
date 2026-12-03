"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/alert";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { resendVerificationAction } from "../../actions";

export function ResendVerificationForm() {
  const [state, action] = useActionState(resendVerificationAction, initialFormState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <TextField label="Correo electrónico" name="email" type="email" autoComplete="email" required error={state.errors?.email} />
      <SubmitButton variant="secondary" className="w-full" pendingLabel="Enviando…">
        Enviar otro enlace
      </SubmitButton>
    </form>
  );
}
