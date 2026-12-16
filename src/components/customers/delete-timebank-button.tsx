import { useRouter } from "@tanstack/react-router";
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
import { formatHours } from "#/lib/format.ts";
import { deleteTimebankFn } from "#/server/customers.fn.ts";
import type { TimebankRow } from "#/server/customers.ts";

/** Asks before deleting. The server decides if it is allowed, and says why when it is not. */
export function DeleteTimebankButton({
  customerId,
  timebank,
}: {
  customerId: string;
  timebank: TimebankRow;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setRefusal(null);
    try {
      const result = await deleteTimebankFn({ data: { customerId, timebankId: timebank.id } });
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
      <AlertDialogTrigger render={<Button variant="destructive" size="sm" />}>
        Ta bort
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Ta bort timbanken?</AlertDialogTitle>
          <AlertDialogDescription>
            {formatHours(timebank.hours)} köpta {timebank.purchasedAt}. Det går inte att ångra.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {refusal && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{refusal}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Avbryt</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={pending} onClick={remove}>
            {pending && <Spinner data-icon="inline-start" />}
            Ta bort
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
