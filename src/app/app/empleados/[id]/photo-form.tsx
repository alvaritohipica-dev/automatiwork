"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { PHOTO_ACCEPT } from "@/lib/files/rules";
import { uploadPhotoAction } from "../actions";

export function PhotoForm({ employeeId }: { employeeId: string }) {
  const [state, action] = useActionState(uploadPhotoAction.bind(null, employeeId), initialFormState);
  return (
    <form action={action} className="space-y-2">
      <FormMessage status={state.status} message={state.message} />
      <label htmlFor="photo" className="block text-sm font-medium text-zinc-800">
        Cambiar foto
      </label>
      <input
        id="photo"
        name="photo"
        type="file"
        accept={PHOTO_ACCEPT}
        required
        className="block w-full text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-brand-50 file:px-2 file:py-1.5 file:font-medium file:text-brand-800"
      />
      <p className="text-xs text-zinc-500">JPG, PNG o WEBP. Máximo 2 MB.</p>
      <SubmitButton size="sm" variant="secondary" className="w-full" pendingLabel="Subiendo…">
        Guardar foto
      </SubmitButton>
    </form>
  );
}
