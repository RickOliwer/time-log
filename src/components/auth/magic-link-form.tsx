import { useForm, useSelector } from "@tanstack/react-form";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { authClient } from "#/lib/auth-client.ts";
import { magicLinkSchema } from "#/lib/schemas/auth.ts";
import { MAGIC_LINK_VALID_MINUTES } from "#/lib/session-policy.ts";

/** How a customer contact signs in: they give their email and get a link. No password. */
export function MagicLinkForm() {
  const form = useForm({
    defaultValues: { email: "" },
    validators: {
      onChange: magicLinkSchema,
      onSubmitAsync: async ({ value }) => {
        const { error } = await authClient.signIn.magicLink({ email: value.email.trim() });
        // Only a rate limit is shown. Whether the address belongs to a customer is never revealed.
        return error?.status === 429
          ? "För många försök. Vänta en minut och försök igen."
          : error
            ? "Något gick fel. Försök igen om en stund."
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
          Om adressen hör till en kund har vi skickat en inloggningslänk. Den fungerar i{" "}
          {MAGIC_LINK_VALID_MINUTES} minuter.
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

        <SubmitButton pending={isSubmitting}>Skicka inloggningslänk</SubmitButton>
      </FieldGroup>
    </form>
  );
}
