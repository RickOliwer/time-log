import { sql } from "drizzle-orm";
import { check, date, index, integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";

import { ALERT_KINDS } from "#/lib/alert-kinds.ts";

// Money is whole SEK (ex moms) and time is whole minutes or hours. Dates are calendar dates
// (`YYYY-MM-DD` strings), never timestamps, so no time zone can move a work day.
//
// Nothing that carries money history is ever deleted with its customer: the foreign keys
// RESTRICT, and a customer is archived instead (`archivedAt`).

/** `'a', 'b'` for use inside a CHECK constraint. Only ever fed our own constant lists. */
const sqlList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "));

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const customer = pgTable(
  "customer",
  {
    id: id(),
    name: text().notNull(),
    orgNr: text("org_nr"),
    /** The rate overtime is invoiced at, SEK per hour ex moms. */
    hourlyRateSek: integer("hourly_rate_sek").notNull().default(1250),
    /** An alert goes out when the hours left fall to this many or fewer. */
    lowBalanceThresholdHours: integer("low_balance_threshold_hours").notNull().default(5),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    check("customer_name_not_blank", sql`length(btrim(${t.name})) > 0`),
    check("customer_hourly_rate_not_negative", sql`${t.hourlyRateSek} >= 0`),
    check("customer_threshold_not_negative", sql`${t.lowBalanceThresholdHours} >= 0`),
  ],
);

/** One purchase of prepaid hours. A customer can buy several over time. */
export const timebank = pgTable(
  "timebank",
  {
    id: id(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "restrict" }),
    hours: integer().notNull(),
    /** What the customer paid for all the hours, SEK ex moms. */
    priceSek: integer("price_sek").notNull(),
    purchasedAt: date("purchased_at", { mode: "string" }).notNull(),
    note: text(),
    createdAt: createdAt(),
  },
  (t) => [
    check("timebank_hours_positive", sql`${t.hours} > 0`),
    check("timebank_price_not_negative", sql`${t.priceSek} >= 0`),
    index("timebank_customer_idx").on(t.customerId),
  ],
);

/** A session of work. Which bank pays for it is worked out by the ledger, not stored. */
export const timeEntry = pgTable(
  "time_entry",
  {
    id: id(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "restrict" }),
    workDate: date("work_date", { mode: "string" }).notNull(),
    minutesWorked: integer("minutes_worked").notNull(),
    /** Every started hour is billed: `ceil(minutes_worked / 60)`. The database enforces it. */
    billedHours: integer("billed_hours").notNull(),
    description: text().notNull(),
    /** The user who logged it. A foreign key to the user table is added with auth. */
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    check("time_entry_minutes_positive", sql`${t.minutesWorked} > 0`),
    // Integer division truncates, so (m + 59) / 60 is m / 60 rounded up.
    check(
      "time_entry_billed_hours_rounded_up",
      sql`${t.billedHours} = (${t.minutesWorked} + 59) / 60`,
    ),
    check("time_entry_description_not_blank", sql`length(btrim(${t.description})) > 0`),
    index("time_entry_customer_date_idx").on(t.customerId, t.workDate),
  ],
);

/** A record that some overtime has been invoiced. It locks the work up to `invoicedThrough`. */
export const overtimeInvoice = pgTable(
  "overtime_invoice",
  {
    id: id(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "restrict" }),
    hours: integer().notNull(),
    /** The rate at the time, so a later change to the customer's rate does not rewrite history. */
    rateSek: integer("rate_sek").notNull(),
    amountSek: integer("amount_sek").notNull(),
    /** The invoice number in the accounting system, if there is one. */
    invoiceRef: text("invoice_ref"),
    /** Overtime worked on this date or earlier is covered. */
    invoicedThrough: date("invoiced_through", { mode: "string" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("overtime_invoice_hours_positive", sql`${t.hours} > 0`),
    check("overtime_invoice_rate_not_negative", sql`${t.rateSek} >= 0`),
    check(
      "overtime_invoice_amount_is_hours_times_rate",
      sql`${t.amountSek} = ${t.hours} * ${t.rateSek}`,
    ),
    index("overtime_invoice_customer_idx").on(t.customerId, t.invoicedThrough),
  ],
);

/**
 * A low-balance email that has been sent. Keyed by the customer's newest bank, so each kind goes
 * out once per bank: buying a new bank starts the counting again.
 */
export const lowBalanceAlert = pgTable(
  "low_balance_alert",
  {
    id: id(),
    customerId: text("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "restrict" }),
    timebankId: text("timebank_id")
      .notNull()
      .references(() => timebank.id, { onDelete: "restrict" }),
    kind: text({ enum: ALERT_KINDS }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("low_balance_alert_kind_valid", sql`${t.kind} in (${sqlList(ALERT_KINDS)})`),
    unique("low_balance_alert_once_per_bank").on(t.timebankId, t.kind),
    index("low_balance_alert_customer_idx").on(t.customerId),
  ],
);
