import { useHydrated } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Button } from "#/components/ui/button.tsx";
import { Spinner } from "#/components/ui/spinner.tsx";

/**
 * The submit button of a form. It stays disabled until the page has loaded its JavaScript, so a
 * quick click can't submit the form the old way, which would put what was typed in the address.
 */
export function SubmitButton({
  pending,
  disabled = false,
  children,
}: {
  pending: boolean;
  /** Also disabled while something else says the form can't be submitted yet. */
  disabled?: boolean;
  children: ReactNode;
}) {
  const hydrated = useHydrated();

  return (
    <Button type="submit" size="lg" disabled={!hydrated || pending || disabled}>
      {pending && <Spinner data-icon="inline-start" />}
      {children}
    </Button>
  );
}
