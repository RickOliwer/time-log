import { useForm, useSelector } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { authClient } from "#/lib/auth-client.ts";
import { safeRedirectPath } from "#/lib/safe-redirect.ts";
import { loginSchema } from "#/lib/schemas/auth.ts";
import { getSessionContext } from "#/server/session.fn.ts";

export function LoginForm({ redirectTo }: { redirectTo: string | undefined }) {
  const router = useRouter();

  const form = useForm({
    defaultValues: { email: "", password: "" },
    validators: {
      onChange: loginSchema,
      onSubmitAsync: async ({ value }) => {
        const { error } = await authClient.signIn.email({
          email: value.email.trim(),
          password: value.password,
        });
        if (!error) return undefined;

        // One message for a wrong password and an unknown email, so the form never says which.
        return error.status === 429
          ? "För många försök. Vänta en minut och försök igen."
          : "Fel e-postadress eller lösenord.";
      },
    },
    onSubmit: async () => {
      await router.invalidate();
      // Where to go depends on who signed in: admins and customers have separate areas.
      const { session } = await getSessionContext();
      if (!session) return;
      router.history.push(safeRedirectPath(redirectTo, session.role));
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
        <form.Field name="email">
          {(field) => (
            <TextField field={field} label="E-post" type="email" autoComplete="username" />
          )}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <TextField
              field={field}
              label="Lösenord"
              type="password"
              autoComplete="current-password"
            />
          )}
        </form.Field>

        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting || isSubmitSuccessful}>Logga in</SubmitButton>
      </FieldGroup>
    </form>
  );
}
