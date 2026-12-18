import { useHydrated, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "#/components/ui/alert-dialog.tsx";
import { Alert, AlertDescription } from "#/components/ui/alert.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Spinner } from "#/components/ui/spinner.tsx";

/** Stops the monthly timbank, after asking. The timbanks it already made stay. */
export function StopMonthlyTimebankButton({
  stop,
  onStopped,
}: {
  stop: () => Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string }>;
  onStopped: () => Promise<void> | void;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setRefusal(null);
    try {
      const result = await stop();
      if (!result.ok) {
        setRefusal(result.message);
        return;
      }
      setOpen(false);
      await router.invalidate();
      await onStopped();
    } catch {
      setRefusal("Något gick fel. Försök igen.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setRefusal(null);
      }}
    >
      <AlertDialogTrigger disabled={!hydrated} render={<Button variant="outline" />}>
        Stäng av månadstimbanken
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Stäng av månadstimbanken?</AlertDialogTitle>
          <AlertDialogDescription>
            Inga nya månader läggs till. Timbankerna som redan finns ligger kvar, med sina timmar.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {refusal && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{refusal}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Avbryt</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={pending} onClick={confirm}>
            {pending && <Spinner data-icon="inline-start" />}
            Stäng av
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
