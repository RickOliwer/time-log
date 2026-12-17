/**
 * What a customer contact may see of their company. This is a copy of exactly the fields the portal
 * shows, written out one by one: a field added to the admin's view later does not reach a customer
 * unless someone adds it here on purpose. Not shown to customers: the organisation number, the
 * hourly rate, the low-balance threshold, an admin's notes on a timbank, who logged the work, and
 * whether a period is locked.
 */
import type { CustomerStatus } from "./customer-summary.ts";
import type { CustomerDetail } from "./customers.ts";

export interface PortalView {
  readonly company: string;
  readonly status: CustomerStatus;
  readonly purchasedHours: number;
  readonly remainingHours: number;
  readonly uninvoicedOvertimeHours: number;
  /** SEK ex moms. */
  readonly uninvoicedOvertimeSek: number;
  /** Oldest first, the order the hours are used in. */
  readonly timebanks: readonly {
    readonly id: string;
    readonly purchasedAt: string;
    readonly hours: number;
    readonly remainingHours: number;
    /** SEK ex moms. */
    readonly priceSek: number;
  }[];
  /** Newest work first. */
  readonly entries: readonly {
    readonly id: string;
    readonly workDate: string;
    /** The hours billed. The real time worked is never shown to a customer. */
    readonly billedHours: number;
    readonly description: string;
    readonly overtimeHours: number;
  }[];
}

export function toPortalView(detail: CustomerDetail): PortalView {
  const { customer, summary } = detail;

  return {
    company: customer.name,
    status: summary.status,
    purchasedHours: summary.purchasedHours,
    remainingHours: summary.remainingHours,
    uninvoicedOvertimeHours: summary.uninvoicedOvertimeHours,
    uninvoicedOvertimeSek: summary.uninvoicedOvertimeSek,
    timebanks: detail.timebanks.map((bank) => ({
      id: bank.id,
      purchasedAt: bank.purchasedAt,
      hours: bank.hours,
      remainingHours: bank.remainingHours,
      priceSek: bank.priceSek,
    })),
    entries: detail.entries.map((entry) => ({
      id: entry.id,
      workDate: entry.workDate,
      billedHours: entry.billedHours,
      description: entry.description,
      overtimeHours: entry.overtimeHours,
    })),
  };
}
