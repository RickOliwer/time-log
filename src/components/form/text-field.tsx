import type { AnyFieldApi } from "@tanstack/react-form";

import { Field, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { fieldErrors } from "#/lib/field-errors.ts";

/** A labelled text input wired to a TanStack Form field, with its validation errors. */
export function TextField({
  field,
  label,
  type = "text",
  autoComplete,
}: {
  field: AnyFieldApi;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
}) {
  const invalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      <Input
        id={field.name}
        name={field.name}
        type={type}
        autoComplete={autoComplete}
        value={field.state.value}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
      />
      {invalid && <FieldError errors={fieldErrors(field.state.meta.errors)} />}
    </Field>
  );
}
