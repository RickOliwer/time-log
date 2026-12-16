import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextareaField } from "#/components/form/textarea-field.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { minutesFromParts } from "#/lib/duration.ts";
import { formatHours } from "#/lib/format.ts";
import { timeEntrySchema, type TimeEntryFormValues } from "#/lib/schemas/time-entry.ts";
import { billedHoursFor } from "#/server/ledger.ts";

/**
 * "Debiteras: 4 h" while typing. It uses the ledger's own rule (every started hour is billed), so
 * the preview and what is stored can't disagree. Nothing is shown until the time is valid.
 */
function BilledPreview({ hours, minutes }: { hours: string; minutes: string }) {
  const total = minutesFromParts(hours, minutes);
  const billed = total !== null && total >= 1 ? formatHours(billedHoursFor(total)) : "–";

  return (
    <p role="status" aria-live="polite" className="text-sm font-medium">
      Debiteras: {billed}
    </p>
  );
}

/** One piece of work. Used to log work and to edit it. */
export function TimeEntryForm({
  defaultValues,
  submitLabel,
  save,
  onSaved,
}: {
  defaultValues: TimeEntryFormValues;
  submitLabel: string;
  /** Sends the values to the server. Returns a message when the server refused them. */
  save: (values: TimeEntryFormValues) => Promise<string | undefined>;
  onSaved: () => Promise<void> | void;
}) {
  const form = useForm({
    defaultValues,
    validators: {
      onChange: timeEntrySchema,
      onSubmitAsync: ({ value }) => save(value),
    },
    onSubmit: async () => {
      await onSaved();
    },
  });

  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const isSubmitSuccessful = useSelector(form.store, (state) => state.isSubmitSuccessful);
  const formErrors = useSelector(form.store, (state) => state.errors);
  const hours = useSelector(form.store, (state) => state.values.hours);
  const minutes = useSelector(form.store, (state) => state.values.minutes);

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
        <form.Field name="workDate">
          {(field) => <TextField field={field} label="Datum" type="date" />}
        </form.Field>

        <div className="grid grid-cols-2 gap-4">
          <form.Field name="hours">
            {(field) => <TextField field={field} label="Timmar" inputMode="numeric" />}
          </form.Field>
          <form.Field name="minutes">
            {(field) => <TextField field={field} label="Minuter" inputMode="numeric" />}
          </form.Field>
        </div>

        <BilledPreview hours={hours} minutes={minutes} />

        <form.Field name="description">
          {(field) => (
            <TextareaField
              field={field}
              label="Beskrivning"
              description="Vad du gjorde. Kunden ser det här."
            />
          )}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting || isSubmitSuccessful}>{submitLabel}</SubmitButton>
      </FieldGroup>
    </form>
  );
}
