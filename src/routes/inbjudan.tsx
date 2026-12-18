import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { AuthCard } from "#/components/auth/auth-card.tsx";
import { AcceptInvitationForm } from "#/components/org/accept-invitation-form.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { PASSWORD_MIN_LENGTH } from "#/lib/auth-policy.ts";
import { getInvitationFn } from "#/server/org-admins.fn.ts";

export const Route = createFileRoute("/inbjudan")({
  // The emailed link: /inbjudan?id=<invitation>.
  validateSearch: z.object({ id: z.string().optional() }),
  loaderDeps: ({ search }) => ({ id: search.id }),
  loader: async ({ deps }) =>
    deps.id
      ? { invitationId: deps.id, view: await getInvitationFn({ data: { invitationId: deps.id } }) }
      : { invitationId: null, view: null },
  head: () => ({
    meta: [
      { title: "Inbjudan · Timbank" },
      { name: "robots", content: "noindex, nofollow" },
      // The link is the key: never send it on to another site.
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: Invitation,
});

function Invitation() {
  const { invitationId, view } = Route.useLoaderData();

  if (!invitationId || !view) {
    return (
      <AuthCard title="Inbjudan" description="Öppna länken i mejlet du fick.">
        <InvalidInvitation message="Länken saknar inbjudan. Kontrollera att hela länken kom med." />
      </AuthCard>
    );
  }
  if (!view.ok) {
    return (
      <AuthCard title="Inbjudan" description="Länken kan inte användas.">
        <InvalidInvitation message={view.message} />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={`Gå med i ${view.orgName}`}
      description={`Du blir ${view.role === "owner" ? "ägare" : "administratör"} med adressen ${view.email}. Välj ditt namn och ett lösenord, minst ${PASSWORD_MIN_LENGTH} tecken.`}
    >
      <AcceptInvitationForm invitationId={invitationId} />
    </AuthCard>
  );
}

function InvalidInvitation({ message }: { message: string }) {
  return (
    <Alert variant="destructive" role="alert">
      <AlertTitle>Inbjudan kan inte användas</AlertTitle>
      <AlertDescription>
        {message}{" "}
        <Link to="/login" search={{ metod: "losenord" }} className="underline underline-offset-4">
          Till inloggningen
        </Link>
      </AlertDescription>
    </Alert>
  );
}
