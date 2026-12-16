import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { SwitchField } from "#/components/form/switch-field.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { Alert, AlertDescription } from "#/components/ui/alert.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { customerSchema, type CustomerFormValues } from "#/lib/schemas/customer.ts";

/** The customer's details. Used to create a customer and to edit one. */
export function CustomerForm({
  defaultValues,
  submitLabel,
  showSaved = false,
  save,
  onSaved,
}: {
  defaultValues: CustomerFormValues;
  submitLabel: string;
  /** Say "Sparat" after saving. For a form that stays on the page. */
  showSaved?: boolean;
  /** Sends the values to the server. Returns a message when the server refused them. */
  save: (values: CustomerFormValues) => Promise<string | undefined>;
  onSaved?: () => Promise<void> | void;
}) {
  const form = useForm({
    defaultValues,
    validators: {
      onChange: customerSchema,
      onSubmitAsync: ({ value }) => save(value),
    },
    onSubmit: async () => {
      await onSaved?.();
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
        <form.Field name="orgNr">
          {(field) => (
            <TextField field={field} label="Organisationsnummer (valfritt)" autoComplete="off" />
          )}
        </form.Field>
        <form.Field name="hourlyRateSek">
          {(field) => (
            <TextField
              field={field}
              label="Timpris vid övertid (kr)"
              inputMode="numeric"
              description="Kronor per timme, exkl. moms. Gäller när timbanken är slut."
            />
          )}
        </form.Field>
        <form.Field name="lowBalanceThresholdHours">
          {(field) => (
            <TextField
              field={field}
              label="Varna när det är så här få timmar kvar"
              inputMode="numeric"
              description="Antal timmar. Kunden räknas som ”Låg” när det är så många kvar eller färre."
            />
          )}
        </form.Field>
        <form.Field name="alertContacts">
          {(field) => (
            <SwitchField
              field={field}
              label="Skicka saldovarningar till kundens kontakter"
              description="Av som standard. Slå på bara om kunden vill ha e-post när timmarna börjar ta slut och när de är slut. Du får alltid varningarna själv."
            />
          )}
        </form.Field>

        <FormError errors={formErrors} />
        {showSaved && isSubmitSuccessful && !isSubmitting && (
          <Alert role="status">
            <AlertDescription>Sparat.</AlertDescription>
          </Alert>
        )}

        <SubmitButton pending={isSubmitting}>{submitLabel}</SubmitButton>
      </FieldGroup>
    </form>
  );
}
