import { useForm, useSelector } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { TextField } from "#/components/form/text-field.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { acceptInvitationFormSchema, type AcceptInvitationFormValues } from "#/lib/schemas/org.ts";
import { acceptInvitationFn } from "#/server/org-admins.fn.ts";

/** The invited person chooses their name and password, and is signed in straight away. */
export function AcceptInvitationForm({ invitationId }: { invitationId: string }) {
  const router = useRouter();
  const form = useForm({
    defaultValues: { name: "", password: "", confirmPassword: "" } as AcceptInvitationFormValues,
    validators: {
      onChange: acceptInvitationFormSchema,
      onSubmitAsync: async ({ value }) => {
        try {
          const result = await acceptInvitationFn({ data: { ...value, invitationId } });
          return result.ok ? undefined : result.message;
        } catch {
          return "Något gick fel. Försök igen.";
        }
      },
    },
    onSubmit: async () => {
      // Signed in now: the admin area loads with the new session.
      await router.navigate({ to: "/admin" });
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
          {(field) => <TextField field={field} label="Ditt namn" autoComplete="name" />}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <TextField field={field} label="Lösenord" type="password" autoComplete="new-password" />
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

        <SubmitButton pending={isSubmitting || isSubmitSuccessful}>Gå med</SubmitButton>
      </FieldGroup>
    </form>
  );
}
