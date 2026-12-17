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

/**
 * Emails the invoice basis, after asking. Sending again (after it was sent once) asks with the
 * date it was last sent, so nothing goes out twice by mistake. The server says why when it
 * refuses, and the page reloads its data afterwards to show the new "sent" date. Like the form
 * buttons, it stays disabled until the page has loaded its JavaScript, so an early click isn't lost.
 */
export function SendInvoiceBasisButton({
  sendTo,
  sentOn,
  send,
}: {
  sendTo: string;
  /** The day it was last sent, or null if never. */
  sentOn: string | null;
  send: () => Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string }>;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const label = sentOn ? "Skicka igen" : `Skicka till ${sendTo}`;

  async function confirm() {
    setPending(true);
    setRefusal(null);
    try {
      const result = await send();
      if (!result.ok) {
        setRefusal(result.message);
        return;
      }
      setOpen(false);
      await router.invalidate();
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
      <AlertDialogTrigger
        disabled={!hydrated}
        render={<Button size="lg" variant={sentOn ? "outline" : "default"} />}
      >
        {label}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {sentOn ? "Skicka underlaget igen?" : "Skicka underlaget?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {sentOn
              ? `Det skickades redan ${sentOn}. Det skickas en gång till, till ${sendTo}.`
              : `Underlaget skickas till ${sendTo}, med CSV-filen som bilaga.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {refusal && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{refusal}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Avbryt</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={confirm}>
            {pending && <Spinner data-icon="inline-start" />}
            Skicka
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
