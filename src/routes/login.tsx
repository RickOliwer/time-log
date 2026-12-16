import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod";

import { AuthCard } from "#/components/auth/auth-card.tsx";
import { LoginForm } from "#/components/auth/login-form.tsx";
import { MagicLinkForm } from "#/components/auth/magic-link-form.tsx";
import { safeRedirectPath } from "#/lib/safe-redirect.ts";
import { getSessionContext } from "#/server/session.fn.ts";

const subtleLink = "text-muted-foreground text-sm underline-offset-4 hover:underline";

export const Route = createFileRoute("/login")({
  // `metod=losenord` is the admins' form. Customers have no password: they get a login link.
  validateSearch: z.object({
    redirect: z.string().optional(),
    metod: z.literal("losenord").optional(),
  }),
  beforeLoad: async ({ search }) => {
    // Someone who is already signed in skips the form.
    const { session } = await getSessionContext();
    if (session) throw redirect({ href: safeRedirectPath(search.redirect, session.role) });
  },
  head: () => ({
    meta: [{ title: "Logga in · Timbank" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: Login,
});

function Login() {
  const { redirect: redirectTo, metod } = Route.useSearch();

  if (metod === "losenord") {
    return (
      <AuthCard title="Logga in som admin" description="Med e-post och lösenord.">
        <LoginForm redirectTo={redirectTo} />
        <div className="flex flex-col gap-2">
          <Link to="/glomt-losenord" className={subtleLink}>
            Glömt lösenordet?
          </Link>
          <Link to="/login" className={subtleLink}>
            Jag är kund
          </Link>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Logga in"
      description="Ange din e-postadress så skickar vi en länk som loggar in dig."
    >
      <MagicLinkForm />
      <Link to="/login" search={{ metod: "losenord" }} className={subtleLink}>
        Admin? Logga in med lösenord
      </Link>
    </AuthCard>
  );
}
