import type { AnyFieldApi } from "@tanstack/react-form";

import { Field, FieldContent, FieldDescription, FieldLabel } from "#/components/ui/field.tsx";
import { Switch } from "#/components/ui/switch.tsx";

/** An on/off switch wired to a TanStack Form field that holds a boolean. */
export function SwitchField({
  field,
  label,
  description,
}: {
  field: AnyFieldApi;
  label: string;
  description?: string;
}) {
  return (
    <Field orientation="horizontal">
      <Switch
        id={field.name}
        name={field.name}
        checked={field.state.value === true}
        onCheckedChange={(checked) => field.handleChange(checked)}
        onBlur={field.handleBlur}
      />
      <FieldContent>
        <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>
    </Field>
  );
}
