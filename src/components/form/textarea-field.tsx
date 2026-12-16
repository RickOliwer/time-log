import type { AnyFieldApi } from "@tanstack/react-form";

import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Textarea } from "#/components/ui/textarea.tsx";
import { fieldErrors } from "#/lib/field-errors.ts";

/** A labelled multi-line input wired to a TanStack Form field, with its validation errors. */
export function TextareaField({
  field,
  label,
  description,
  rows = 3,
}: {
  field: AnyFieldApi;
  label: string;
  description?: string;
  rows?: number;
}) {
  const invalid = field.state.meta.isTouched && !field.state.meta.isValid;

  return (
    <Field data-invalid={invalid}>
      <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
      <Textarea
        id={field.name}
        name={field.name}
        rows={rows}
        value={field.state.value}
        onChange={(event) => field.handleChange(event.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={invalid}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
      {invalid && <FieldError errors={fieldErrors(field.state.meta.errors)} />}
    </Field>
  );
}
