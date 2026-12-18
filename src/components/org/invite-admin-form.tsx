import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "#/components/ui/field.tsx";
import { Switch } from "#/components/ui/switch.tsx";
import { inviteAdminSchema, type InviteAdminFormValues } from "#/lib/schemas/org.ts";

/** The owner invites someone to the org. They get an email with a link to join. */
export function InviteAdminForm({
  save,
  onSaved,
}: {
  /** Sends the values to the server. Returns a message when the server refused them. */
  save: (values: InviteAdminFormValues) => Promise<string | undefined>;
  onSaved: () => Promise<void> | void;
}) {
  const form = useForm({
    defaultValues: { email: "", role: "admin" } as InviteAdminFormValues,
    validators: {
      onChange: inviteAdminSchema,
      onSubmitAsync: ({ value }) => save(value),
    },
    onSubmit: async ({ formApi }) => {
      formApi.reset();
      await onSaved();
    },
  });

  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const formErrors = useSelector(form.store, (state) => state.errors);

  return (
    <form
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit().catch(() => undefined);
      }}
    >
      <FieldGroup>
        <form.Field name="email">
          {(field) => (
            <TextField
              field={field}
              label="E-postadress"
              type="email"
              autoComplete="off"
              description="Personen får ett mejl med en länk, där de väljer namn och lösenord. Länken gäller i en vecka."
            />
          )}
        </form.Field>
        <form.Field name="role">
          {(field) => (
            <Field orientation="horizontal">
              <Switch
                id={field.name}
                name={field.name}
                checked={field.state.value === "owner"}
                onCheckedChange={(checked) => field.handleChange(checked ? "owner" : "admin")}
                onBlur={field.handleBlur}
              />
              <FieldContent>
                <FieldLabel htmlFor={field.name}>Ägare</FieldLabel>
                <FieldDescription>
                  En ägare kan också bjuda in och ta bort administratörer. Annars blir personen
                  administratör och sköter kunderna och timbankerna.
                </FieldDescription>
              </FieldContent>
            </Field>
          )}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting}>Skicka inbjudan</SubmitButton>
      </FieldGroup>
    </form>
  );
}
