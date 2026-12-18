import { createFileRoute, useHydrated, useNavigate } from "@tanstack/react-router";

import { Button } from "#/components/ui/button.tsx";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const navigate = useNavigate();
  const hydrated = useHydrated();
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center gap-4 px-6">
      <h1 className="text-3xl font-semibold">Hej världen – Timbank</h1>
      <p className="text-muted-foreground">
        Logga in för att se hur många timmar som finns kvar i din timbank.
      </p>
      <Button disabled={!hydrated} onClick={() => navigate({ to: "/login" })}>
        Kom igång
      </Button>
    </main>
  );
}
