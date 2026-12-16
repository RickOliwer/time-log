import { useForm, useSelector } from "@tanstack/react-form";
import { Link, useRouter } from "@tanstack/react-router";

import { FormError } from "#/components/form/form-error.tsx";
import { SubmitButton } from "#/components/form/submit-button.tsx";
import { FieldGroup } from "#/components/ui/field.tsx";
import { authClient } from "#/lib/auth-client.ts";
import { homePathFor } from "#/lib/roles.ts";
import { getSessionContext } from "#/server/session.fn.ts";

/**
 * The page the emailed link opens. Signing in happens on the click, not on opening the page: mail
 * programs and virus scanners often open links before the person does, and that must not use the
 * link up.
 */
export function ConfirmMagicLinkForm({ token }: { token: string }) {
  const router = useRouter();

  const form = useForm({
    defaultValues: {},
    validators: {
      onSubmitAsync: async () => {
        const invalid = "Länken är inte giltig eller har redan använts. Be om en ny.";
        try {
          await authClient.magicLink.verify({ query: { token } });
          // A bad link doesn't come back as an error: it redirects to the home page. So the
          // answer is whether we are signed in now.
          const { session } = await getSessionContext();
          return session ? undefined : invalid;
        } catch {
          return invalid;
        }
      },
    },
    onSubmit: async () => {
      await router.invalidate();
      const { session } = await getSessionContext();
      if (session) router.history.push(homePathFor(session.role));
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
        <FormError errors={formErrors} />

        <SubmitButton pending={isSubmitting || isSubmitSuccessful}>Logga in</SubmitButton>

        {formErrors.length > 0 && (
          <Link
            to="/login"
            className="text-muted-foreground text-sm underline-offset-4 hover:underline"
          >
            Få en ny länk
          </Link>
        )}
      </FieldGroup>
    </form>
  );
}
