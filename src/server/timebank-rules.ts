/**
 * What an admin may do to a customer's timbanks. Pure, like the ledger: callers pass in the
 * customer's banks, work and invoices, and get back whether the change is allowed. The messages
 * are shown to the admin as they are.
 *
 * Why these rules exist:
 * - A bank bought on or before the latest `invoicedThrough` would cover overtime that has already
 *   been invoiced, and the ledger would report more invoiced overtime than was worked.
 * - A bank that has paid for work can't be deleted, or the work would turn into overtime.
 */

import {
  allocate,
  balance,
  latestInvoicedThrough,
  isLocked,
  type Bank,
  type OvertimeInvoice,
  type WorkEntry,
} from "./ledger.ts";
import { formatDuration } from "#/lib/duration.ts";

export type RuleResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

/** Everything the ledger knows about one customer. */
export interface CustomerLedger {
  readonly banks: readonly Bank[];
  readonly entries: readonly WorkEntry[];
  readonly invoices: readonly OvertimeInvoice[];
  readonly hourlyRateSek: number;
}

const OK: RuleResult = { ok: true };

function refuse(message: string): RuleResult {
  return { ok: false, message };
}

export function lockedDateMessage(invoices: readonly OvertimeInvoice[]): string {
  return `Datumet ligger i en period som redan är fakturerad (till och med ${latestInvoicedThrough(invoices)}). Välj ett senare datum.`;
}

const LOCKED_BANK_MESSAGE =
  "Timbanken ligger i en period som redan är fakturerad och kan inte ändras eller tas bort.";

/** The ledger throws when invoiced overtime exceeds worked overtime. A change must never cause it. */
export function staysConsistent(ledger: CustomerLedger): RuleResult {
  try {
    balance(ledger);
    return OK;
  } catch (error) {
    if (error instanceof RangeError) {
      return refuse(
        "Ändringen skulle ge mer fakturerad övertid än arbetad övertid. Kontrollera timbankerna.",
      );
    }
    throw error;
  }
}

export function checkAddBank(ledger: CustomerLedger, newBank: Bank): RuleResult {
  if (isLocked(newBank.purchasedAt, ledger.invoices))
    return refuse(lockedDateMessage(ledger.invoices));
  return staysConsistent({ ...ledger, banks: [...ledger.banks, newBank] });
}

/** `changed` is the bank as it would be after the edit, with the same id. */
export function checkEditBank(ledger: CustomerLedger, changed: Bank): RuleResult {
  const existing = ledger.banks.find((bank) => bank.id === changed.id);
  if (!existing) return refuse("Timbanken finns inte.");
  if (isLocked(existing.purchasedAt, ledger.invoices)) return refuse(LOCKED_BANK_MESSAGE);
  if (isLocked(changed.purchasedAt, ledger.invoices))
    return refuse(lockedDateMessage(ledger.invoices));

  return staysConsistent({
    ...ledger,
    banks: ledger.banks.map((bank) => (bank.id === changed.id ? changed : bank)),
  });
}

/**
 * A bank can only go while it is unused, outside invoiced periods, and has sent no alerts. A
 * month's timbank also stays while the monthly timbank is on (`monthlyActive`): it would only be
 * made again.
 */
export function checkDeleteBank(
  ledger: CustomerLedger,
  bankId: string,
  options: { readonly hasAlerts: boolean; readonly monthlyActive: boolean },
): RuleResult {
  const existing = ledger.banks.find((bank) => bank.id === bankId);
  if (!existing) return refuse("Timbanken finns inte.");
  if (options.monthlyActive) {
    return refuse(
      "Timbanken skapas av månadstimbanken och kan inte tas bort medan den är på. Stäng av månadstimbanken eller ändra timbanken i stället.",
    );
  }
  if (isLocked(existing.purchasedAt, ledger.invoices)) return refuse(LOCKED_BANK_MESSAGE);

  const usage = allocate(ledger.banks, ledger.entries).banks.find((bank) => bank.bankId === bankId);
  if (usage && usage.usedMinutes > 0) {
    return refuse(
      `Timbanken har använts (${formatDuration(usage.usedMinutes)}) och kan inte tas bort.`,
    );
  }
  if (options.hasAlerts) {
    return refuse("Timbanken har skickat varningar och kan inte tas bort.");
  }

  return staysConsistent({ ...ledger, banks: ledger.banks.filter((bank) => bank.id !== bankId) });
}
