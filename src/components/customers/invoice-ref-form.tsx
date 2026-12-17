import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { invoiceRefSchema, type InvoiceRefFormValues } from "#/lib/schemas/invoice.ts";

/** Sets or changes the invoice number of a recorded invoice. */
export function InvoiceRefForm({
  defaultValues,
  save,
  onSaved,
}: {
  defaultValues: InvoiceRefFormValues;
  /** Sends the values to the server. Returns a message when the server refused them. */
  save: (values: InvoiceRefFormValues) => Promise<string | undefined>;
  onSaved: () => Promise<void> | void;
}) {
  const form = useForm({
    defaultValues,
    validators: {
      onChange: invoiceRefSchema,
      onSubmitAsync: ({ value }) => save(value),
    },
    onSubmit: async () => {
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
        <form.Field name="invoiceRef">
          {(field) => (
            <TextField
              field={field}
              label="Fakturanummer"
              description="Numret från bokföringsprogrammet, när fakturan är skapad. Lämna tomt om det inte finns än."
            />
          )}
        </form.Field>
        <FormError errors={formErrors} />
        <SubmitButton pending={isSubmitting}>Spara fakturanummer</SubmitButton>
      </FieldGroup>
    </form>
  );
}
