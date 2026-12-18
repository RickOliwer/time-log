import type { AnyFieldApi } from "@tanstack/react-form";

import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { fieldErrors } from "#/lib/field-errors.ts";

/** A labelled text input wired to a TanStack Form field, with its validation errors. */
export function TextField({
  field,
  label,
  type = "text",
  autoComplete,
  inputMode,
  description,
}: {
  field: AnyFieldApi;
  label: string;
  /** `month` is a month picker where the browser has one, and a text box (`2027-01`) elsewhere. */
  type?: "text" | "email" | "password" | "date" | "month";
  autoComplete?: string;
  /** `numeric` brings up the number keypad on a phone, without the quirks of type="number". */
  inputMode?: "numeric" | "text";
  /** A hint shown under the field. */
  description?: string;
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
        inputMode={inputMode}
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
