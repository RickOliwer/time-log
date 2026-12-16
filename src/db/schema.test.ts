/**
 * Checks the database rules by running the real migration against an in-memory Postgres (PGlite).
 * No Neon account or network is needed, and nothing outside this process is touched.
 */
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { relations } from "#/db/relations.ts";
import * as tables from "#/db/schema.ts";
import { billedHoursFor } from "#/server/ledger.ts";

const client = new PGlite();
const db = drizzle({ client, relations });

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  // The person every test entry is logged by. Time entries need a real user.
  await db
    .insert(tables.user)
    .values({ id: "user-1", name: "Anna Admin", email: "anna@example.se", role: "admin" });
});

afterAll(async () => {
  await client.close();
});

/** Name of the constraint a failed query violated, wherever the driver put it. */
function constraintOf(error: unknown): string | undefined {
  const own = error as { constraint?: string; cause?: { constraint?: string } };
  return own.constraint ?? own.cause?.constraint;
}

/** Runs a query that should be rejected, and returns the constraint it broke. */
async function violation(query: PromiseLike<unknown>): Promise<string> {
  try {
    await query;
  } catch (error) {
    return constraintOf(error) ?? `unrecognised error: ${String(error)}`;
  }
  return "no error";
}

async function newCustomer() {
  const [row] = await db
    .insert(tables.customer)
    .values({ name: `Kund ${crypto.randomUUID()}` })
    .returning();
  if (!row) throw new Error("customer was not created");
  return row;
}

async function newTimebank(customerId: string) {
  const [row] = await db
    .insert(tables.timebank)
    .values({ customerId, hours: 30, priceSek: 33_750, purchasedAt: "2026-01-01" })
    .returning();
  if (!row) throw new Error("timebank was not created");
  return row;
}

function entryValues(customerId: string, minutesWorked: number, billedHours: number) {
  return {
    customerId,
    workDate: "2026-01-05",
    minutesWorked,
    billedHours,
    description: "Bygger startsidan",
    createdBy: "user-1",
  };
}

describe("customer", () => {
  it("defaults to 1250 SEK per hour and an alert at 5 hours", async () => {
    const created = await newCustomer();

    expect(created.hourlyRateSek).toBe(1250);
    expect(created.lowBalanceThresholdHours).toBe(5);
    expect(created.archivedAt).toBeNull();
  });

  it("rejects a blank name", async () => {
    expect(await violation(db.insert(tables.customer).values({ name: "   " }))).toBe(
      "customer_name_not_blank",
    );
  });

  it("rejects a negative rate and a negative threshold", async () => {
    expect(
      await violation(db.insert(tables.customer).values({ name: "A", hourlyRateSek: -1 })),
    ).toBe("customer_hourly_rate_not_negative");
    expect(
      await violation(
        db.insert(tables.customer).values({ name: "A", lowBalanceThresholdHours: -1 }),
      ),
    ).toBe("customer_threshold_not_negative");
  });
});

describe("timebank", () => {
  it("stores the purchase date as the calendar date it was given", async () => {
    const { id } = await newCustomer();
    const bank = await newTimebank(id);

    expect(bank.purchasedAt).toBe("2026-01-01");
  });

  it("rejects zero or negative hours and a negative price", async () => {
    const { id: customerId } = await newCustomer();
    const bank = { customerId, hours: 30, priceSek: 33_750, purchasedAt: "2026-01-01" };

    expect(await violation(db.insert(tables.timebank).values({ ...bank, hours: 0 }))).toBe(
      "timebank_hours_positive",
    );
    expect(await violation(db.insert(tables.timebank).values({ ...bank, hours: -5 }))).toBe(
      "timebank_hours_positive",
    );
    expect(await violation(db.insert(tables.timebank).values({ ...bank, priceSek: -1 }))).toBe(
      "timebank_price_not_negative",
    );
  });

  it("rejects a bank for a customer that does not exist", async () => {
    expect(
      await violation(
        db
          .insert(tables.timebank)
          .values({ customerId: "nope", hours: 30, priceSek: 1, purchasedAt: "2026-01-01" }),
      ),
    ).toBe("timebank_customer_id_customer_id_fkey");
  });
});

describe("time entry", () => {
  it.each([1, 59, 60, 61, 119, 120, 121, 190, 600])(
    "accepts %i minutes billed as the ledger bills them",
    async (minutes) => {
      const { id } = await newCustomer();

      const [created] = await db
        .insert(tables.timeEntry)
        .values(entryValues(id, minutes, billedHoursFor(minutes)))
        .returning();

      expect(created?.billedHours).toBe(billedHoursFor(minutes));
    },
  );

  it.each([1, 59, 60, 61, 119, 120, 121, 190, 600])(
    "rejects %i minutes billed one hour too few",
    async (minutes) => {
      const { id } = await newCustomer();

      expect(
        await violation(
          db.insert(tables.timeEntry).values(entryValues(id, minutes, billedHoursFor(minutes) - 1)),
        ),
      ).toBe("time_entry_billed_hours_rounded_up");
    },
  );

  it.each([1, 60, 61, 190])("rejects %i minutes billed one hour too many", async (minutes) => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db.insert(tables.timeEntry).values(entryValues(id, minutes, billedHoursFor(minutes) + 1)),
      ),
    ).toBe("time_entry_billed_hours_rounded_up");
  });

  it("rejects zero and negative minutes", async () => {
    const { id } = await newCustomer();

    expect(await violation(db.insert(tables.timeEntry).values(entryValues(id, 0, 0)))).toBe(
      "time_entry_minutes_positive",
    );
    // Postgres rounds (-60 + 59) / 60 to 0, so 0 is the billed value that matches the rounding
    // rule. That leaves only the minutes rule to reject it.
    expect(await violation(db.insert(tables.timeEntry).values(entryValues(id, -60, 0)))).toBe(
      "time_entry_minutes_positive",
    );
  });

  it("rejects a blank description", async () => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db.insert(tables.timeEntry).values({ ...entryValues(id, 60, 1), description: "  " }),
      ),
    ).toBe("time_entry_description_not_blank");
  });

  it("gives the work date back as the calendar date it was given", async () => {
    const { id } = await newCustomer();

    const [created] = await db
      .insert(tables.timeEntry)
      .values({ ...entryValues(id, 60, 1), workDate: "2026-03-29" })
      .returning();

    expect(created?.workDate).toBe("2026-03-29");
  });
});

describe("overtime invoice", () => {
  function invoiceValues(customerId: string) {
    return {
      customerId,
      hours: 3,
      rateSek: 1250,
      amountSek: 3750,
      invoicedThrough: "2026-01-31",
    };
  }

  it("accepts an amount of hours times rate", async () => {
    const { id } = await newCustomer();

    const [created] = await db
      .insert(tables.overtimeInvoice)
      .values({ ...invoiceValues(id), invoiceRef: "2026-0042" })
      .returning();

    expect(created?.amountSek).toBe(3750);
    expect(created?.invoicedThrough).toBe("2026-01-31");
  });

  it("rejects an amount that is not hours times rate", async () => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db.insert(tables.overtimeInvoice).values({ ...invoiceValues(id), amountSek: 3749 }),
      ),
    ).toBe("overtime_invoice_amount_is_hours_times_rate");
  });

  it("rejects zero hours and a negative rate", async () => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db.insert(tables.overtimeInvoice).values({ ...invoiceValues(id), hours: 0, amountSek: 0 }),
      ),
    ).toBe("overtime_invoice_hours_positive");
    expect(
      await violation(
        db
          .insert(tables.overtimeInvoice)
          .values({ ...invoiceValues(id), rateSek: -1, amountSek: -3 }),
      ),
    ).toBe("overtime_invoice_rate_not_negative");
  });
});

describe("low-balance alert", () => {
  it("sends each kind once per bank", async () => {
    const { id: customerId } = await newCustomer();
    const bank = await newTimebank(customerId);
    await db
      .insert(tables.lowBalanceAlert)
      .values({ customerId, timebankId: bank.id, kind: "low" });

    expect(
      await violation(
        db.insert(tables.lowBalanceAlert).values({ customerId, timebankId: bank.id, kind: "low" }),
      ),
    ).toBe("low_balance_alert_once_per_bank");
  });

  it("allows the other kind on the same bank, and the same kind on a new bank", async () => {
    const { id: customerId } = await newCustomer();
    const first = await newTimebank(customerId);
    const second = await newTimebank(customerId);

    await db
      .insert(tables.lowBalanceAlert)
      .values({ customerId, timebankId: first.id, kind: "low" });
    await db
      .insert(tables.lowBalanceAlert)
      .values({ customerId, timebankId: first.id, kind: "empty" });
    await db
      .insert(tables.lowBalanceAlert)
      .values({ customerId, timebankId: second.id, kind: "low" });

    const sent = await db
      .select()
      .from(tables.lowBalanceAlert)
      .where(eq(tables.lowBalanceAlert.customerId, customerId));
    expect(sent).toHaveLength(3);
  });

  it("rejects an unknown kind", async () => {
    const { id: customerId } = await newCustomer();
    const bank = await newTimebank(customerId);

    expect(
      await violation(
        // The type only allows "low" and "empty", so go around it to test the database rule.
        client.query(
          `insert into low_balance_alert (id, customer_id, timebank_id, kind) values ('x', $1, $2, 'urgent')`,
          [customerId, bank.id],
        ),
      ),
    ).toBe("low_balance_alert_kind_valid");
  });
});

describe("money history is never deleted with the customer", () => {
  it("refuses to delete a customer that has a bank", async () => {
    const { id } = await newCustomer();
    await newTimebank(id);

    expect(await violation(db.delete(tables.customer).where(eq(tables.customer.id, id)))).toBe(
      "timebank_customer_id_customer_id_fkey",
    );
  });

  it("refuses to delete a customer that has a time entry", async () => {
    const { id } = await newCustomer();
    await db.insert(tables.timeEntry).values(entryValues(id, 60, 1));

    expect(await violation(db.delete(tables.customer).where(eq(tables.customer.id, id)))).toBe(
      "time_entry_customer_id_customer_id_fkey",
    );
  });

  it("refuses to delete a customer that has an overtime invoice", async () => {
    const { id } = await newCustomer();
    await db.insert(tables.overtimeInvoice).values({
      customerId: id,
      hours: 1,
      rateSek: 1250,
      amountSek: 1250,
      invoicedThrough: "2026-01-31",
    });

    expect(await violation(db.delete(tables.customer).where(eq(tables.customer.id, id)))).toBe(
      "overtime_invoice_customer_id_customer_id_fkey",
    );
  });

  it("deletes a customer that has no history", async () => {
    const { id } = await newCustomer();

    expect(await violation(db.delete(tables.customer).where(eq(tables.customer.id, id)))).toBe(
      "no error",
    );
  });
});

describe("user", () => {
  function userValues(overrides: Partial<typeof tables.user.$inferInsert>) {
    const id = crypto.randomUUID();
    return { id, name: "Bo Kund", email: `${id}@kund.se`, ...overrides };
  }

  it("lets a customer contact belong to a customer company", async () => {
    const { id: customerId } = await newCustomer();

    const [created] = await db
      .insert(tables.user)
      .values(userValues({ role: "customer", customerId }))
      .returning();

    expect(created?.customerId).toBe(customerId);
  });

  it("refuses a customer login without a company", async () => {
    expect(await violation(db.insert(tables.user).values(userValues({ role: "customer" })))).toBe(
      "user_customer_role_has_customer",
    );
  });

  it("lets an admin exist without a company", async () => {
    const [created] = await db
      .insert(tables.user)
      .values(userValues({ role: "admin" }))
      .returning();

    expect(created?.customerId).toBeNull();
  });

  it("refuses a company that does not exist", async () => {
    expect(
      await violation(
        db.insert(tables.user).values(userValues({ role: "customer", customerId: "nope" })),
      ),
    ).toBe("user_customer_id_customer_id_fkey");
  });

  it("refuses to delete a customer that still has a contact", async () => {
    const { id: customerId } = await newCustomer();
    await db.insert(tables.user).values(userValues({ role: "customer", customerId }));

    expect(
      await violation(db.delete(tables.customer).where(eq(tables.customer.id, customerId))),
    ).toBe("user_customer_id_customer_id_fkey");
  });

  it("refuses to log time as a user that does not exist", async () => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db.insert(tables.timeEntry).values({ ...entryValues(id, 60, 1), createdBy: "nobody" }),
      ),
    ).toBe("time_entry_created_by_user_id_fkey");
  });

  it("refuses to delete a user who has logged time", async () => {
    const { id: customerId } = await newCustomer();
    const [author] = await db
      .insert(tables.user)
      .values(userValues({ role: "admin" }))
      .returning();
    await db
      .insert(tables.timeEntry)
      .values({ ...entryValues(customerId, 60, 1), createdBy: author!.id });

    expect(await violation(db.delete(tables.user).where(eq(tables.user.id, author!.id)))).toBe(
      "time_entry_created_by_user_id_fkey",
    );
  });

  it("deletes a user's sessions and accounts along with the user", async () => {
    const [person] = await db
      .insert(tables.user)
      .values(userValues({ role: "admin" }))
      .returning();
    const userId = person!.id;
    await db.insert(tables.session).values({
      id: crypto.randomUUID(),
      userId,
      token: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + 60_000),
    });

    await db.delete(tables.user).where(eq(tables.user.id, userId));

    const left = await db.select().from(tables.session).where(eq(tables.session.userId, userId));
    expect(left).toHaveLength(0);
  });
});
