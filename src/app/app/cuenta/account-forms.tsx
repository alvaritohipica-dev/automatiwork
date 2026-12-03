"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/alert";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { changePasswordAction } from "@/app/(auth)/actions";
import { updateProfileAction } from "./actions";

export function ProfileForm({ name }: { name: string }) {
  const [state, action] = useActionState(updateProfileAction, initialFormState);
  return (
    <form action={action} className="space-y-4 sm:max-w-md" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <TextField label="Nombre y apellidos" name="name" required defaultValue={state.values?.name ?? name} error={state.errors?.name} autoComplete="name" />
      <SubmitButton pendingLabel="Guardando…">Guardar</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, initialFormState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-4 sm:max-w-md" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <TextField label="Contraseña actual" name="currentPassword" type="password" autoComplete="current-password" required error={state.errors?.currentPassword} />
      <TextField label="Contraseña nueva" name="password" type="password" autoComplete="new-password" required hint="Mínimo 10 caracteres." error={state.errors?.password} />
      <TextField label="Repite la contraseña nueva" name="passwordConfirm" type="password" autoComplete="new-password" required error={state.errors?.passwordConfirm} />
      <SubmitButton pendingLabel="Cambiando…">Cambiar contraseña</SubmitButton>
    </form>
  );
}
