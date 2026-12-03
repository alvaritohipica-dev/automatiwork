"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/alert";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { signUpAction } from "../actions";

export function SignUpForm() {
  const [state, action] = useActionState(signUpAction, initialFormState);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <TextField label="Nombre y apellidos" name="name" autoComplete="name" required defaultValue={state.values?.name} error={state.errors?.name} />
      <TextField label="Correo electrónico" name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={state.errors?.email} />
      <TextField
        label="Contraseña"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint="Mínimo 10 caracteres. Mejor una frase larga que no uses en otros sitios."
        error={state.errors?.password}
      />
      <TextField label="Repite la contraseña" name="passwordConfirm" type="password" autoComplete="new-password" required error={state.errors?.passwordConfirm} />
      <div className="space-y-1">
        <label className="flex items-start gap-2 text-sm text-zinc-700">
          <input type="checkbox" name="acceptTerms" className="mt-0.5 size-4 rounded border-zinc-300" />
          <span>
            Acepto las{" "}
            <Link href="/legal/condiciones" target="_blank" className="font-medium text-brand-700 underline">
              condiciones de uso
            </Link>{" "}
            y la{" "}
            <Link href="/legal/privacidad" target="_blank" className="font-medium text-brand-700 underline">
              política de privacidad
            </Link>
            .
          </span>
        </label>
        {state.errors?.acceptTerms ? <p className="text-sm text-red-700">{state.errors.acceptTerms}</p> : null}
      </div>
      <SubmitButton className="w-full" pendingLabel="Creando cuenta…">
        Crear cuenta
      </SubmitButton>
    </form>
  );
}
