import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { contactSchema, type ContactFormValues } from "#/lib/schemas/contact.ts";

/** A new contact at a customer. They get an email, and need no password. */
export function ContactForm({
  save,
  onSaved,
}: {
  /** Sends the values to the server. Returns a message when the server refused them. */
  save: (values: ContactFormValues) => Promise<string | undefined>;
  onSaved: () => Promise<void> | void;
}) {
  const form = useForm({
    defaultValues: { name: "", email: "" } satisfies ContactFormValues,
    validators: {
      onChange: contactSchema,
      onSubmitAsync: ({ value }) => save(value),
    },
    onSubmit: async () => {
      await onSaved();
    },
  });

  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const isSubmitSuccessful = useSelector(form.store, (state) => state.isSubmitSuccessful);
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
        <form.Field name="name">
          {(field) => <TextField field={field} label="Namn" autoComplete="off" />}
        </form.Field>
        <form.Field name="email">
          {(field) => (
            <TextField
              field={field}
              label="E-postadress"
              type="email"
              autoComplete="off"
              description="Personen får ett mejl och loggar in med en länk. Inget lösenord behövs."
            />
          )}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting || isSubmitSuccessful}>Lägg till kontakt</SubmitButton>
      </FieldGroup>
    </form>
  );
}
