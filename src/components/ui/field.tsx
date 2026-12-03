import type { ComponentProps, ReactNode } from "react";

const control =
  "block w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-zinc-900 shadow-sm placeholder:text-zinc-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-zinc-100";

function controlClass(error?: string) {
  return `${control} ${error ? "border-red-500" : "border-zinc-300"}`;
}

type FieldShell = { label: string; name: string; error?: string; hint?: ReactNode; required?: boolean };

function Shell({ label, name, error, hint, required, children }: FieldShell & { children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={name} className="block text-sm font-medium text-zinc-800">
        {label}
        {required ? <span aria-hidden="true" className="text-red-600"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${name}-error`} className="text-sm text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${name}-hint`} className="text-xs text-zinc-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const describedBy = (name: string, error?: string, hint?: ReactNode) =>
  error ? `${name}-error` : hint ? `${name}-hint` : undefined;

export function TextField({
  label,
  name,
  error,
  hint,
  required,
  ...props
}: FieldShell & Omit<ComponentProps<"input">, "name">) {
  return (
    <Shell label={label} name={name} error={error} hint={hint} required={required}>
      <input
        id={name}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(name, error, hint)}
        className={controlClass(error)}
        {...props}
      />
    </Shell>
  );
}

export function SelectField({
  label,
  name,
  error,
  hint,
  required,
  options,
  ...props
}: FieldShell & Omit<ComponentProps<"select">, "name"> & { options: readonly { value: string; label: string }[] }) {
  return (
    <Shell label={label} name={name} error={error} hint={hint} required={required}>
      <select
        id={name}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(name, error, hint)}
        className={controlClass(error)}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Shell>
  );
}

export function TextAreaField({
  label,
  name,
  error,
  hint,
  required,
  ...props
}: FieldShell & Omit<ComponentProps<"textarea">, "name">) {
  return (
    <Shell label={label} name={name} error={error} hint={hint} required={required}>
      <textarea
        id={name}
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(name, error, hint)}
        className={controlClass(error)}
        rows={4}
        {...props}
      />
    </Shell>
  );
}
