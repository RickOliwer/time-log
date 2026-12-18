import { balance, type Bank, type OvertimeInvoice, type WorkEntry } from "./ledger.ts";
import { monthSplit, type Month } from "./monthly-timebank.ts";

/**
 * What the admin sees for a customer at a glance. In order of importance:
 * - error:    the data doesn't add up (more overtime invoiced than worked).
 * - overtime: overtime has been worked that is not invoiced yet.
 * - empty:    all the time is used.
 * - low:      the time left is at or below the customer's threshold (whole hours).
 * - none:     the customer has no timbank.
 * - ok:       otherwise.
 */
export type CustomerStatus = "error" | "overtime" | "empty" | "low" | "none" | "ok";

export interface CustomerSummary {
  readonly id: string;
  readonly name: string;
  readonly orgNr: string | null;
  readonly status: CustomerStatus;
  readonly purchasedMinutes: number;
  readonly remainingMinutes: number;
  readonly uninvoicedOvertimeMinutes: number;
  /** SEK ex moms. */
  readonly uninvoicedOvertimeSek: number;
  /**
   * For a customer with monthly timbanks: this month's timbank and what was saved from earlier
   * months. Null for everyone else.
   */
  readonly monthly: ReturnType<typeof monthSplit> | null;
}

export function summarizeCustomer(input: {
  readonly id: string;
  readonly name: string;
  readonly orgNr: string | null;
  readonly hourlyRateSek: number;
  readonly lowBalanceThresholdHours: number;
  /** `month` is set on the timbanks the monthly timbank made. */
  readonly banks: readonly (Bank & { readonly month?: Month | null })[];
  readonly entries: readonly WorkEntry[];
  readonly invoices: readonly OvertimeInvoice[];
  /** This month in Sweden. Needed for the month split; without it there is none. */
  readonly currentMonth?: Month;
}): CustomerSummary {
  const identity = { id: input.id, name: input.name, orgNr: input.orgNr };

  try {
    const result = balance(input);
    return {
      ...identity,
      status: statusOf({
        hasBanks: input.banks.length > 0,
        remainingMinutes: result.remainingMinutes,
        uninvoicedOvertimeMinutes: result.uninvoicedOvertimeMinutes,
        thresholdHours: input.lowBalanceThresholdHours,
      }),
      purchasedMinutes: result.purchasedMinutes,
      remainingMinutes: result.remainingMinutes,
      uninvoicedOvertimeMinutes: result.uninvoicedOvertimeMinutes,
      uninvoicedOvertimeSek: result.uninvoicedOvertimeSek,
      monthly: monthlyOf(input, result.banks),
    };
  } catch (error) {
    // One customer with bad data must not hide all the others.
    if (!(error instanceof RangeError)) throw error;
    return {
      ...identity,
      status: "error",
      purchasedMinutes: 0,
      remainingMinutes: 0,
      uninvoicedOvertimeMinutes: 0,
      uninvoicedOvertimeSek: 0,
      monthly: null,
    };
  }
}

function monthlyOf(
  input: Parameters<typeof summarizeCustomer>[0],
  usage: readonly { readonly bankId: string; readonly remainingMinutes: number }[],
): CustomerSummary["monthly"] {
  if (!input.currentMonth || !input.banks.some((bank) => bank.month)) return null;
  const banks = input.banks.map((bank) => ({
    month: bank.month ?? null,
    hours: bank.hours,
    remainingMinutes: usage.find((used) => used.bankId === bank.id)?.remainingMinutes ?? 0,
  }));
  return monthSplit(banks, input.currentMonth);
}

export function statusOf(input: {
  readonly hasBanks: boolean;
  readonly remainingMinutes: number;
  readonly uninvoicedOvertimeMinutes: number;
  readonly thresholdHours: number;
}): CustomerStatus {
  if (input.uninvoicedOvertimeMinutes > 0) return "overtime";
  if (!input.hasBanks) return "none";
  if (input.remainingMinutes === 0) return "empty";
  if (input.remainingMinutes <= input.thresholdHours * 60) return "low";
  return "ok";
}
