import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { monthlyTimebankSchema, type MonthlyTimebankFormValues } from "#/lib/schemas/customer.ts";
import { priceRuleText, suggestedMonthlyPriceSek } from "#/server/monthly-timebank.ts";

/**
 * Starts or changes a customer's monthly timbank. Typing the hours fills in the suggested price
 * (20 % off from 30 h a month); the price can still be changed to whatever was agreed.
 */
export function MonthlyTimebankForm({
  defaultValues,
  hourlyRateSek,
  submitLabel,
  save,
  onSaved,
}: {
  defaultValues: MonthlyTimebankFormValues;
  /** The customer's hourly rate, which the suggested price is worked out from. */
  hourlyRateSek: number;
  submitLabel: string;
  /** Sends the values to the server. Returns a message when the server refused them. */
  save: (values: MonthlyTimebankFormValues) => Promise<string | undefined>;
  onSaved: () => Promise<void> | void;
}) {
  const form = useForm({
    defaultValues,
    validators: {
      onChange: monthlyTimebankSchema,
      onSubmitAsync: ({ value }) => save(value),
    },
    onSubmit: async () => {
      await onSaved();
    },
  });

  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const isSubmitSuccessful = useSelector(form.store, (state) => state.isSubmitSuccessful);
  const formErrors = useSelector(form.store, (state) => state.errors);
  const hoursText = useSelector(form.store, (state) => state.values.hours);
  const hours = /^\d+$/.test(hoursText.trim()) ? Number(hoursText) : null;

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
          name="hours"
          listeners={{
            onChange: ({ value }) => {
              if (!/^\d+$/.test(value.trim()) || Number(value) < 1) return;
              form.setFieldValue(
                "priceSek",
                String(suggestedMonthlyPriceSek(Number(value), hourlyRateSek)),
              );
            },
          }}
        >
          {(field) => <TextField field={field} label="Timmar i månaden" inputMode="numeric" />}
        </form.Field>
        <form.Field name="priceSek">
          {(field) => (
            <TextField
              field={field}
              label="Pris per månad (kr)"
              inputMode="numeric"
              description={
                hours !== null && hours >= 1
                  ? `${priceRuleText(hours, hourlyRateSek)} Exkl. moms. Du kan ändra priset.`
                  : "Exkl. moms."
              }
            />
          )}
        </form.Field>
        <form.Field name="fromMonth">
          {(field) => (
            <TextField
              field={field}
              label="Från och med månad"
              type="month"
              description="Varje månad från och med den här får en egen timbank den 1:a. Timmar som inte används sparas till nästa månad."
            />
          )}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting || isSubmitSuccessful}>{submitLabel}</SubmitButton>
      </FieldGroup>
    </form>
  );
}
