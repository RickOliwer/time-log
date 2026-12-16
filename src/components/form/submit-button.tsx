import { useHydrated } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Button } from "#/components/ui/button.tsx";
import { Spinner } from "#/components/ui/spinner.tsx";

/**
 * The submit button of a form. It stays disabled until the page has loaded its JavaScript, so a
 * quick click can't submit the form the old way, which would put what was typed in the address.
 */
export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  const hydrated = useHydrated();

  return (
    <Button type="submit" size="lg" disabled={!hydrated || pending}>
      {pending && <Spinner data-icon="inline-start" />}
      {children}
    </Button>
  );
}
