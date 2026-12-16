import { Link } from "@tanstack/react-router";

import { buttonVariants } from "#/components/ui/button.tsx";

/** What anyone sees at an address that matches no page, signed in or not. */
export function PageNotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-6 py-16">
      <h1 className="text-2xl font-semibold">Sidan hittades inte</h1>
      <p className="text-muted-foreground">Adressen stämmer inte, eller sidan finns inte längre.</p>
      <Link to="/" className={buttonVariants({ variant: "outline" })}>
        Till startsidan
      </Link>
    </main>
  );
}
