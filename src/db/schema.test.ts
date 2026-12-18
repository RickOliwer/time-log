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
import { overtimeAmountSek } from "#/server/ledger.ts";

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

function entryValues(customerId: string, minutesWorked: number) {
  return {
    customerId,
    workDate: "2026-01-05",
    minutesWorked,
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

describe("monthly timbank", () => {
  it("stores a monthly timbank on the customer, or none", async () => {
    const [monthly] = await db
      .insert(tables.customer)
      .values({
        name: "Månad AB",
        monthlyHours: 30,
        monthlyPriceSek: 30_000,
        monthlyFromMonth: "2027-01",
      })
      .returning();
    const [plain] = await db.insert(tables.customer).values({ name: "Vanlig AB" }).returning();

    expect(monthly?.monthlyHours).toBe(30);
    expect(plain?.monthlyHours).toBeNull();
  });

  it("refuses a monthly timbank that is only half filled in", async () => {
    expect(
      await violation(db.insert(tables.customer).values({ name: "Halv AB", monthlyHours: 30 })),
    ).toBe("customer_monthly_all_or_nothing");
  });

  it("refuses zero hours, a negative price and a month that is not a month", async () => {
    const monthly = {
      name: "Fel AB",
      monthlyHours: 30,
      monthlyPriceSek: 30_000,
      monthlyFromMonth: "2027-01",
    };

    expect(
      await violation(db.insert(tables.customer).values({ ...monthly, monthlyHours: 0 })),
    ).toBe("customer_monthly_hours_positive");
    expect(
      await violation(db.insert(tables.customer).values({ ...monthly, monthlyPriceSek: -1 })),
    ).toBe("customer_monthly_price_not_negative");
    expect(
      await violation(
        db.insert(tables.customer).values({ ...monthly, monthlyFromMonth: "2027-13" }),
      ),
    ).toBe("customer_monthly_from_is_month");
  });

  it("makes at most one timbank per customer and month, while other timbanks are unlimited", async () => {
    const { id: customerId } = await newCustomer();
    const bank = { customerId, hours: 30, priceSek: 30_000, purchasedAt: "2027-01-01" };

    await db.insert(tables.timebank).values({ ...bank, month: "2027-01" });
    await db.insert(tables.timebank).values(bank);
    await db.insert(tables.timebank).values(bank);

    expect(await violation(db.insert(tables.timebank).values({ ...bank, month: "2027-01" }))).toBe(
      "timebank_one_per_month",
    );
    expect(await violation(db.insert(tables.timebank).values({ ...bank, month: "januari" }))).toBe(
      "timebank_month_is_month",
    );
  });
});

describe("time entry", () => {
  // Work is drawn from the banks to the exact minute, so only the minutes are stored.
  it.each([1, 59, 60, 61, 130, 190, 600])("stores %i minutes as they are", async (minutes) => {
    const { id } = await newCustomer();

    const [created] = await db
      .insert(tables.timeEntry)
      .values(entryValues(id, minutes))
      .returning();

    expect(created?.minutesWorked).toBe(minutes);
    expect(created?.billedHours).toBeNull();
  });

  it("rejects zero and negative minutes", async () => {
    const { id } = await newCustomer();

    expect(await violation(db.insert(tables.timeEntry).values(entryValues(id, 0)))).toBe(
      "time_entry_minutes_positive",
    );
    expect(await violation(db.insert(tables.timeEntry).values(entryValues(id, -60)))).toBe(
      "time_entry_minutes_positive",
    );
  });

  it("rejects a blank description", async () => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db.insert(tables.timeEntry).values({ ...entryValues(id, 60), description: "  " }),
      ),
    ).toBe("time_entry_description_not_blank");
  });

  it("gives the work date back as the calendar date it was given", async () => {
    const { id } = await newCustomer();

    const [created] = await db
      .insert(tables.timeEntry)
      .values({ ...entryValues(id, 60), workDate: "2026-03-29" })
      .returning();

    expect(created?.workDate).toBe("2026-03-29");
  });
});

describe("overtime invoice", () => {
  function invoiceValues(customerId: string) {
    return {
      customerId,
      minutes: 70,
      rateSek: 1250,
      amountSek: 1458,
      invoicedThrough: "2026-01-31",
    };
  }

  it("accepts an amount billed by the minute, as the ledger prices it", async () => {
    const { id } = await newCustomer();

    const [created] = await db
      .insert(tables.overtimeInvoice)
      .values({ ...invoiceValues(id), invoiceRef: "2026-0042" })
      .returning();

    expect(created?.amountSek).toBe(overtimeAmountSek(70, 1250));
    expect(created?.minutes).toBe(70);
    expect(created?.invoicedThrough).toBe("2026-01-31");
  });

  it.each([1, 3, 59, 70, 130, 600])(
    "agrees with the ledger on the price of %i minutes",
    async (minutes) => {
      const { id } = await newCustomer();
      const amountSek = overtimeAmountSek(minutes, 1250);

      const [created] = await db
        .insert(tables.overtimeInvoice)
        .values({ ...invoiceValues(id), minutes, amountSek })
        .returning();

      expect(created?.amountSek).toBe(amountSek);
    },
  );

  it.each([1457, 1459, 2500])("rejects %i SEK for 70 minutes at 1250 SEK/h", async (amountSek) => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db.insert(tables.overtimeInvoice).values({ ...invoiceValues(id), amountSek }),
      ),
    ).toBe("overtime_invoice_amount_is_minutes_times_rate");
  });

  it("rejects zero minutes and a negative rate", async () => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db
          .insert(tables.overtimeInvoice)
          .values({ ...invoiceValues(id), minutes: 0, amountSek: 0 }),
      ),
    ).toBe("overtime_invoice_minutes_positive");
    // (60 * -1 + 30) / 60 truncates to 0, so only the rate rule rejects it.
    expect(
      await violation(
        db
          .insert(tables.overtimeInvoice)
          .values({ ...invoiceValues(id), minutes: 60, rateSek: -1, amountSek: 0 }),
      ),
    ).toBe("overtime_invoice_rate_not_negative");
  });

  it("still accepts an invoice in whole hours, as the code before this change writes it", async () => {
    const { id } = await newCustomer();

    const [created] = await db
      .insert(tables.overtimeInvoice)
      .values({
        customerId: id,
        hours: 2,
        rateSek: 1250,
        amountSek: 2500,
        invoicedThrough: "2026-01-31",
      })
      .returning();

    expect(created?.minutes).toBeNull();
  });

  it("rejects an invoice with neither minutes nor hours", async () => {
    const { id } = await newCustomer();

    expect(
      await violation(
        db
          .insert(tables.overtimeInvoice)
          .values({ customerId: id, rateSek: 1250, amountSek: 0, invoicedThrough: "2026-01-31" }),
      ),
    ).toBe("overtime_invoice_has_time");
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
    await db.insert(tables.timeEntry).values(entryValues(id, 60));

    expect(await violation(db.delete(tables.customer).where(eq(tables.customer.id, id)))).toBe(
      "time_entry_customer_id_customer_id_fkey",
    );
  });

  it("refuses to delete a customer that has an overtime invoice", async () => {
    const { id } = await newCustomer();
    await db.insert(tables.overtimeInvoice).values({
      customerId: id,
      minutes: 60,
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
        db.insert(tables.timeEntry).values({ ...entryValues(id, 60), createdBy: "nobody" }),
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
      .values({ ...entryValues(customerId, 60), createdBy: author!.id });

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

describe("orgs", () => {
  async function newOrg() {
    const id = crypto.randomUUID();
    await db
      .insert(tables.organization)
      .values({ id, name: `Org ${id}`, slug: `org-${id}`, createdAt: new Date() });
    return id;
  }

  async function newAdmin() {
    const id = crypto.randomUUID();
    await db
      .insert(tables.user)
      .values({ id, name: "Admin", email: `${id}@example.se`, role: "admin" });
    return id;
  }

  function membership(userId: string, organizationId: string, role = "admin") {
    return db
      .insert(tables.member)
      .values({ id: crypto.randomUUID(), userId, organizationId, role, createdAt: new Date() });
  }

  it("gives a new, empty database no org", async () => {
    // The migration turns the one business of before into the org "Capace", but only when there
    // was one: these tests start from an empty database.
    const capace = await db
      .select()
      .from(tables.organization)
      .where(eq(tables.organization.slug, "capace"));

    expect(capace).toEqual([]);
  });

  it("lets an admin belong to one org, and no more", async () => {
    const admin = await newAdmin();
    const first = await newOrg();
    const second = await newOrg();

    await membership(admin, first, "owner");

    expect(await violation(membership(admin, second))).toBe("member_user_unique");
    expect(await violation(membership(admin, first))).toBe("member_user_unique");
  });

  it("keeps an org that has customers: they belong to it", async () => {
    const org = await newOrg();
    await db.insert(tables.customer).values({ name: "Orgens kund", organizationId: org });

    expect(
      await violation(db.delete(tables.organization).where(eq(tables.organization.id, org))),
    ).toBe("customer_organization_id_organization_id_fkey");
  });

  it("refuses a customer in an org that does not exist", async () => {
    expect(
      await violation(
        db.insert(tables.customer).values({ name: "Vilse", organizationId: "no-such-org" }),
      ),
    ).toBe("customer_organization_id_organization_id_fkey");
  });

  it("is not a platform owner unless set", async () => {
    const admin = await newAdmin();
    const [row] = await db
      .select({ platformOwner: tables.user.platformOwner })
      .from(tables.user)
      .where(eq(tables.user.id, admin));

    expect(row?.platformOwner).toBe(false);
  });
});
