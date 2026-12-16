import { useRouter } from "@tanstack/react-router";

import { Button } from "#/components/ui/button.tsx";
import { authClient } from "#/lib/auth-client.ts";

export function SignOutButton() {
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    await router.invalidate();
    router.history.push("/login");
  }

  return (
    <Button variant="outline" size="sm" onClick={signOut}>
      Logga ut
    </Button>
  );
}
