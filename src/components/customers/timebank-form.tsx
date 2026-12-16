import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { timebankSchema, type TimebankFormValues } from "#/lib/schemas/customer.ts";

/** One purchase of prepaid hours. Used to add a timbank and to edit one. */
export function TimebankForm({
  defaultValues,
  submitLabel,
  save,
  onSaved,
}: {
  defaultValues: TimebankFormValues;
  submitLabel: string;
  /** Sends the values to the server. Returns a message when the server refused them. */
  save: (values: TimebankFormValues) => Promise<string | undefined>;
  onSaved: () => Promise<void> | void;
}) {
  const form = useForm({
    defaultValues,
    validators: {
      onChange: timebankSchema,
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
        <form.Field name="hours">
          {(field) => <TextField field={field} label="Antal timmar" inputMode="numeric" />}
        </form.Field>
        <form.Field name="priceSek">
          {(field) => (
            <TextField
              field={field}
              label="Pris (kr)"
              inputMode="numeric"
              description="Vad kunden betalar för alla timmarna, exkl. moms."
            />
          )}
        </form.Field>
        <form.Field name="purchasedAt">
          {(field) => (
            <TextField
              field={field}
              label="Inköpsdatum"
              type="date"
              description="Arbete före det här datumet använder inte timbanken."
            />
          )}
        </form.Field>
        <form.Field name="note">
          {(field) => <TextField field={field} label="Anteckning (valfritt)" autoComplete="off" />}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting || isSubmitSuccessful}>{submitLabel}</SubmitButton>
      </FieldGroup>
    </form>
  );
}
