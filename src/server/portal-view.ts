/**
 * What a customer contact may see of their company. This is a copy of exactly the fields the portal
 * shows, written out one by one: a field added to the admin's view later does not reach a customer
 * unless someone adds it here on purpose. Not shown to customers: the organisation number, the
 * hourly rate, the low-balance threshold, an admin's notes on a timbank, who logged the work, and
 * whether a period is locked.
 */
import type { CustomerStatus, CustomerSummary } from "./customer-summary.ts";
import type { CustomerDetail } from "./customers.ts";

export interface PortalView {
  readonly company: string;
  readonly status: CustomerStatus;
  readonly purchasedMinutes: number;
  readonly remainingMinutes: number;
  readonly uninvoicedOvertimeMinutes: number;
  /** SEK ex moms. */
  readonly uninvoicedOvertimeSek: number;
  /** This month's timbank and the hours saved from earlier months, for a monthly customer. */
  readonly monthly: CustomerSummary["monthly"];
  /** Oldest first, the order the hours are used in. */
  readonly timebanks: readonly {
    readonly id: string;
    readonly purchasedAt: string;
    readonly hours: number;
    readonly remainingMinutes: number;
    /** SEK ex moms. */
    readonly priceSek: number;
  }[];
  /** Newest work first. */
  readonly entries: readonly {
    readonly id: string;
    readonly workDate: string;
    /** The time worked, which is exactly what is drawn from the timbank. */
    readonly minutesWorked: number;
    readonly description: string;
    readonly overtimeMinutes: number;
  }[];
}

export function toPortalView(detail: CustomerDetail): PortalView {
  const { customer, summary } = detail;

  return {
    company: customer.name,
    status: summary.status,
    purchasedMinutes: summary.purchasedMinutes,
    remainingMinutes: summary.remainingMinutes,
    uninvoicedOvertimeMinutes: summary.uninvoicedOvertimeMinutes,
    uninvoicedOvertimeSek: summary.uninvoicedOvertimeSek,
    monthly: summary.monthly,
    timebanks: detail.timebanks.map((bank) => ({
      id: bank.id,
      purchasedAt: bank.purchasedAt,
      hours: bank.hours,
      remainingMinutes: bank.remainingMinutes,
      priceSek: bank.priceSek,
    })),
    entries: detail.entries.map((entry) => ({
      id: entry.id,
      workDate: entry.workDate,
      minutesWorked: entry.minutesWorked,
      description: entry.description,
      overtimeMinutes: entry.overtimeMinutes,
    })),
  };
}
