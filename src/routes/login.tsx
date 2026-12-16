import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { z } from "zod";

import { AuthCard } from "#/components/auth/auth-card.tsx";
import { LoginForm } from "#/components/auth/login-form.tsx";
import { safeRedirectPath } from "#/lib/safe-redirect.ts";
import { getSessionContext } from "#/server/session.fn.ts";

export const Route = createFileRoute("/login")({
  validateSearch: z.object({ redirect: z.string().optional() }),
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
  const { redirect: redirectTo } = Route.useSearch();

  return (
    <AuthCard title="Logga in" description="Timbank">
      <LoginForm redirectTo={redirectTo} />
      <Link
        to="/glomt-losenord"
        className="text-muted-foreground text-sm underline-offset-4 hover:underline"
      >
        Glömt lösenordet?
      </Link>
    </AuthCard>
  );
}
