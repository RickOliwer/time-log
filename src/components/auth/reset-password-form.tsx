import { useForm, useSelector } from "@tanstack/react-form";
import { Link } from "@tanstack/react-router";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { buttonVariants } from "#/components/ui/button.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { authClient } from "#/lib/auth-client.ts";
import { resetPasswordSchema } from "#/lib/schemas/auth.ts";

/** Choosing a password: for an invited person's first one, and for a reset. */
export function ResetPasswordForm({ token }: { token: string }) {
  const form = useForm({
    defaultValues: { newPassword: "", confirmPassword: "" },
    validators: {
      onChange: resetPasswordSchema,
      onSubmitAsync: async ({ value }) => {
        const { error } = await authClient.resetPassword({ newPassword: value.newPassword, token });
        if (!error) return undefined;
        return error.status === 429
          ? "För många försök. Vänta en minut och försök igen."
          : "Länken är inte giltig eller har gått ut. Be om en ny.";
      },
    },
  });

  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const isSubmitSuccessful = useSelector(form.store, (state) => state.isSubmitSuccessful);
  const formErrors = useSelector(form.store, (state) => state.errors);

  if (isSubmitSuccessful) {
    return (
      <div className="flex flex-col gap-4">
        <Alert role="status">
          <AlertTitle>Ditt lösenord är sparat</AlertTitle>
          <AlertDescription>Du kan logga in nu.</AlertDescription>
        </Alert>
        <Link to="/login" search={{ metod: "losenord" }} className={buttonVariants({ size: "lg" })}>
          Logga in
        </Link>
      </div>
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
        <form.Field name="newPassword">
          {(field) => (
            <TextField
              field={field}
              label="Nytt lösenord"
              type="password"
              autoComplete="new-password"
            />
          )}
        </form.Field>
        <form.Field name="confirmPassword">
          {(field) => (
            <TextField
              field={field}
              label="Upprepa lösenordet"
              type="password"
              autoComplete="new-password"
            />
          )}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting}>Spara lösenord</SubmitButton>
      </FieldGroup>
    </form>
  );
}
