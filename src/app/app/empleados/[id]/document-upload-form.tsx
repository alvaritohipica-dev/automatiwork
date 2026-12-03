"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/alert";
import { SelectField, TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { DOCUMENT_ACCEPT, DOCUMENT_CATEGORIES } from "@/lib/files/rules";
import { uploadDocumentAction } from "../actions";

export function DocumentUploadForm({ employeeId }: { employeeId: string }) {
  const [state, action] = useActionState(uploadDocumentAction.bind(null, employeeId), initialFormState);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success") formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      <FormMessage status={state.status} message={state.message} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Título" name="title" required maxLength={150} defaultValue={state.status === "error" ? state.values?.title : ""} error={state.errors?.title} />
        <SelectField
          label="Categoría"
          name="category"
          required
          defaultValue={state.status === "error" ? state.values?.category : "contrato"}
          error={state.errors?.category}
          options={DOCUMENT_CATEGORIES}
        />
      </div>
      <TextField
        label="Archivo"
        name="file"
        type="file"
        accept={DOCUMENT_ACCEPT}
        required
        error={state.errors?.file}
        hint="PDF, JPG, PNG o WEBP. Máximo 4 MB."
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-medium file:text-brand-800"
      />
      <SubmitButton pendingLabel="Subiendo…">Subir documento</SubmitButton>
    </form>
  );
}
