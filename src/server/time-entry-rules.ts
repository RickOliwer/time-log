/**
 * What an admin may do to logged work. Pure, like the ledger and the timbank rules: callers pass
 * in the customer's banks, work and invoices, and get back whether the change is allowed.
 *
 * Work on or before the latest `invoicedThrough` is locked: an invoice already covers it, so it
 * can't be added, changed, moved or deleted. A change must also never leave more overtime
 * invoiced than worked.
 */

import { isLocked, type WorkEntry } from "./ledger.ts";
import {
  lockedDateMessage,
  staysConsistent,
  type CustomerLedger,
  type RuleResult,
} from "./timebank-rules.ts";

const OK: RuleResult = { ok: true };

const LOCKED_ENTRY_MESSAGE =
  "Arbetet ligger i en period som redan är fakturerad och kan inte ändras eller tas bort.";

function refuse(message: string): RuleResult {
  return { ok: false, message };
}

export function checkAddEntry(
  ledger: CustomerLedger,
  newEntry: Pick<WorkEntry, "workDate" | "minutesWorked">,
): RuleResult {
  if (isLocked(newEntry.workDate, ledger.invoices))
    return refuse(lockedDateMessage(ledger.invoices));
  return staysConsistent({ ...ledger, entries: [...ledger.entries, { id: "new", ...newEntry }] });
}

/** `changed` is the entry as it would be after the edit, with the same id. */
export function checkEditEntry(ledger: CustomerLedger, changed: WorkEntry): RuleResult {
  const existing = ledger.entries.find((entry) => entry.id === changed.id);
  if (!existing) return refuse("Posten finns inte.");
  // Both dates count: work can't be moved out of an invoiced period, or into one.
  if (isLocked(existing.workDate, ledger.invoices)) return refuse(LOCKED_ENTRY_MESSAGE);
  if (isLocked(changed.workDate, ledger.invoices))
    return refuse(lockedDateMessage(ledger.invoices));

  return staysConsistent({
    ...ledger,
    entries: ledger.entries.map((entry) => (entry.id === changed.id ? changed : entry)),
  });
}

export function checkDeleteEntry(ledger: CustomerLedger, entryId: string): RuleResult {
  const existing = ledger.entries.find((entry) => entry.id === entryId);
  if (!existing) return refuse("Posten finns inte.");
  if (isLocked(existing.workDate, ledger.invoices)) return refuse(LOCKED_ENTRY_MESSAGE);

  const result = staysConsistent({
    ...ledger,
    entries: ledger.entries.filter((entry) => entry.id !== entryId),
  });
  return result.ok ? OK : result;
}
