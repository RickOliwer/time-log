import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { invoiceSchema, type InvoiceFormValues } from "#/lib/schemas/invoice.ts";

/**
 * Marks overtime as invoiced through a date. Changing the date shows what that would cover (the
 * page reloads the preview), and the button stays off while there is nothing to invoice.
 */
export function InvoiceForm({
  defaultValues,
  canInvoice,
  save,
  onDateChange,
  onSaved,
}: {
  defaultValues: InvoiceFormValues;
  /** False while the chosen date has no overtime to invoice. */
  canInvoice: boolean;
  /** Sends the values to the server. Returns a message when the server refused them. */
  save: (values: InvoiceFormValues) => Promise<string | undefined>;
  /** Called with each complete, real date the admin types or picks. */
  onDateChange: (date: string) => void;
  onSaved: () => Promise<void> | void;
}) {
  const form = useForm({
    defaultValues,
    validators: {
      onChange: invoiceSchema,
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
        <form.Field
          name="through"
          listeners={{
            onChange: ({ value }) => {
              if (invoiceSchema.shape.through.safeParse(value).success) onDateChange(value);
            },
          }}
        >
          {(field) => (
            <TextField
              field={field}
              label="Fakturera övertid till och med"
              type="date"
              description="Allt arbete till och med det här datumet låses när du markerar det som fakturerat."
            />
          )}
        </form.Field>

        <form.Field name="invoiceRef">
          {(field) => (
            <TextField
              field={field}
              label="Fakturanummer (valfritt)"
              description="Numret från ert bokföringsprogram, om du redan har skapat fakturan."
            />
          )}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting || isSubmitSuccessful} disabled={!canInvoice}>
          Markera som fakturerad
        </SubmitButton>
      </FieldGroup>
    </form>
  );
}
