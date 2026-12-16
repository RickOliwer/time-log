import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { authClient } from "#/lib/auth-client.ts";
import { forgotPasswordSchema } from "#/lib/schemas/auth.ts";

export function ForgotPasswordForm() {
  const form = useForm({
    defaultValues: { email: "" },
    validators: {
      onChange: forgotPasswordSchema,
      onSubmitAsync: async ({ value }) => {
        const { error } = await authClient.requestPasswordReset({
          email: value.email.trim(),
          redirectTo: `${window.location.origin}/aterstall-losenord`,
        });
        // Only a rate limit is shown. Whether the address has an account is never revealed.
        return error?.status === 429
          ? "För många försök. Vänta en minut och försök igen."
          : undefined;
      },
    },
  });

  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const isSubmitSuccessful = useSelector(form.store, (state) => state.isSubmitSuccessful);
  const formErrors = useSelector(form.store, (state) => state.errors);

  if (isSubmitSuccessful) {
    return (
      <Alert role="status">
        <AlertTitle>Kolla din e-post</AlertTitle>
        <AlertDescription>
          Om adressen har ett konto har vi skickat en länk. Den fungerar i 24 timmar.
        </AlertDescription>
      </Alert>
    );
  }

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
            <TextField field={field} label="E-post" type="email" autoComplete="username" />
          )}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting}>Skicka länk</SubmitButton>
      </FieldGroup>
    </form>
  );
}
