import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { AuthCard } from "#/components/auth/auth-card.tsx";
import { ResetPasswordForm } from "#/components/auth/reset-password-form.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { PASSWORD_MIN_LENGTH } from "#/lib/auth-policy.ts";

export const Route = createFileRoute("/aterstall-losenord")({
  // Better Auth sends people here with ?token=... when the emailed link is good, or ?error=... when not.
  validateSearch: z.object({ token: z.string().optional(), error: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "Välj lösenord · Timbank" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const { token, error } = Route.useSearch();

  return (
    <AuthCard title="Välj lösenord" description={`Minst ${PASSWORD_MIN_LENGTH} tecken.`}>
      {token && !error ? (
        <ResetPasswordForm token={token} />
      ) : (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Länken är inte giltig</AlertTitle>
          <AlertDescription>
            Den kan ha gått ut eller redan använts.{" "}
            <Link to="/glomt-losenord" className="underline underline-offset-4">
              Få en ny länk
            </Link>
            .
          </AlertDescription>
        </Alert>
      )}
    </AuthCard>
  );
}
