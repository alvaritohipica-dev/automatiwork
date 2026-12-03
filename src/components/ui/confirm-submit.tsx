"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";

/** Botón de envío que pide confirmación antes de una acción irreversible. */
export function ConfirmSubmit({
  confirmMessage,
  children,
  ...props
}: Omit<ComponentProps<"button">, "type" | "onClick"> & { confirmMessage: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || props.disabled}
      onClick={(e) => {
        if (!window.confirm(confirmMessage)) e.preventDefault();
      }}
      {...props}
    >
      {pending ? "Un momento…" : children}
    </button>
  );
}
