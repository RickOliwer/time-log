import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod";

import { AuthCard } from "#/components/auth/auth-card.tsx";
import { ConfirmMagicLinkForm } from "#/components/auth/confirm-magic-link-form.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { homePathFor } from "#/lib/roles.ts";
import { CUSTOMER_SESSION_HOURS } from "#/lib/session-policy.ts";
import { getSessionContext } from "#/server/session.fn.ts";

export const Route = createFileRoute("/logga-in-med-lank")({
  validateSearch: z.object({ token: z.string().optional() }),
  beforeLoad: async () => {
    const { session } = await getSessionContext();
    if (session) throw redirect({ href: homePathFor(session.role) });
  },
  head: () => ({
    meta: [
      { title: "Logga in · Timbank" },
      { name: "robots", content: "noindex, nofollow" },
      // The token is in the address, so it must not follow a click to another site.
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: ConfirmLogin,
});

function ConfirmLogin() {
  const { token } = Route.useSearch();

  return (
    <AuthCard
      title="Logga in"
      description={`Du är inloggad i ${CUSTOMER_SESSION_HOURS} timmar efter att du loggat in.`}
    >
      {token ? (
        <ConfirmMagicLinkForm token={token} />
      ) : (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Länken är inte giltig</AlertTitle>
          <AlertDescription>
            <Link to="/login" className="underline underline-offset-4">
              Få en ny länk
            </Link>
            .
          </AlertDescription>
        </Alert>
      )}
    </AuthCard>
  );
}
