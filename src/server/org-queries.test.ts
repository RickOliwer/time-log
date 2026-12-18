/**
 * The queries that keep orgs apart, run against a real Postgres (PGlite) with every migration.
 * Each test makes two orgs, Ett and Två, and asks from Ett's side.
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { relations } from "#/db/relations.ts";
import * as tables from "#/db/schema.ts";
import { customerInOrg, orgAlertRecipients } from "./org-queries.ts";

const client = new PGlite();
const db = drizzle({ client, relations });

let ett = "";
let tva = "";

async function newOrg(name: string) {
  const id = crypto.randomUUID();
  await db.insert(tables.organization).values({ id, name, slug: id, createdAt: new Date() });
  return id;
}

async function newCustomer(organizationId: string | null) {
  const [row] = await db
    .insert(tables.customer)
    .values({ name: `Kund ${crypto.randomUUID()}`, organizationId })
    .returning({ id: tables.customer.id });
  if (!row) throw new Error("customer was not created");
  return row.id;
}

async function newAdmin(
  name: string,
  organizationId: string | null,
  options: { role?: string; banned?: boolean } = {},
) {
  const id = crypto.randomUUID();
  await db.insert(tables.user).values({
    id,
    name,
    email: `${id}@example.se`,
    role: "admin",
    banned: options.banned ?? false,
  });
  if (organizationId) {
    await db.insert(tables.member).values({
      id: crypto.randomUUID(),
      organizationId,
      userId: id,
      role: options.role ?? "admin",
      createdAt: new Date(),
    });
  }
  return id;
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  ett = await newOrg("Org Ett");
  tva = await newOrg("Org Två");
});

afterAll(async () => {
  await client.close();
});

describe("customerInOrg", () => {
  it("finds a customer of the org", async () => {
    expect(await customerInOrg(db, await newCustomer(ett), ett)).toBe(true);
  });

  it("does not find another org's customer: to Ett it is as if it did not exist", async () => {
    const theirs = await newCustomer(tva);

    expect(await customerInOrg(db, theirs, ett)).toBe(false);
    expect(await customerInOrg(db, "no-such-customer", ett)).toBe(false);
  });

  it("does not find a customer that belongs to no org, for anyone", async () => {
    const orphan = await newCustomer(null);

    expect(await customerInOrg(db, orphan, ett)).toBe(false);
    expect(await customerInOrg(db, orphan, tva)).toBe(false);
  });
});

describe("orgAlertRecipients", () => {
  it("is the org's admins and owner, and nobody from another org", async () => {
    await newAdmin("Anna Ett", ett, { role: "owner" });
    await newAdmin("Bo Ett", ett);
    await newAdmin("Cecilia Två", tva, { role: "owner" });

    const names = (await orgAlertRecipients(db, ett)).map((admin) => admin.name).sort();

    expect(names).toEqual(["Anna Ett", "Bo Ett"]);
  });

  it("leaves out a banned admin and an admin who belongs to no org", async () => {
    const org = await newOrg("Org Tre");
    await newAdmin("Dan Tre", org);
    await newAdmin("Erik Avstängd", org, { banned: true });
    await newAdmin("Fia Utan org", null);

    const names = (await orgAlertRecipients(db, org)).map((admin) => admin.name);

    expect(names).toEqual(["Dan Tre"]);
  });

  it("gives each recipient's name and address, and nothing more", async () => {
    const org = await newOrg("Org Fyra");
    const id = await newAdmin("Gun Fyra", org);

    expect(await orgAlertRecipients(db, org)).toEqual([
      { name: "Gun Fyra", email: `${id}@example.se` },
    ]);
  });
});
