import { createFileRoute, Link } from "@tanstack/react-router";

import { AuthCard } from "#/components/auth/auth-card.tsx";
import { ForgotPasswordForm } from "#/components/auth/forgot-password-form.tsx";

export const Route = createFileRoute("/glomt-losenord")({
  head: () => ({
    meta: [
      { title: "Glömt lösenordet · Timbank" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: ForgotPassword,
});

function ForgotPassword() {
  return (
    <AuthCard
      title="Glömt lösenordet?"
      description="Ange din e-postadress så skickar vi en länk där du väljer ett nytt."
    >
      <ForgotPasswordForm />
      <Link
        to="/login"
        search={{ metod: "losenord" }}
        className="text-muted-foreground text-sm underline-offset-4 hover:underline"
      >
        Tillbaka till inloggningen
      </Link>
    </AuthCard>
  );
}
