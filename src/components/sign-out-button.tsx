import { useRouter } from "@tanstack/react-router";

import { Button } from "#/components/ui/button.tsx";
import { authClient } from "#/lib/auth-client.ts";
import type { Role } from "#/lib/roles.ts";

/** Admins sign out to their password form, customers to the login-link page. */
export function SignOutButton({ role }: { role: Role }) {
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    await router.invalidate();
    router.history.push(role === "admin" ? "/login?metod=losenord" : "/login");
  }

  return (
    <Button variant="outline" size="sm" onClick={signOut}>
      Logga ut
    </Button>
  );
}
