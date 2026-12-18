/**
 * The `orgs` migration turns the one business of before into the org "Capace". It runs on the
 * production data, so it is tested here on data like it: the database is migrated up to just
 * before it, filled, and then the migration runs.
 */
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

const ORGS = "20261218081120_orgs";

const client = new PGlite();
const before = mkdtempSync(join(tmpdir(), "timbank-migrations-"));

/** Runs one migration file, statement by statement, as the migrator does. */
async function runMigration(folder: string): Promise<void> {
  const text = readFileSync(join("drizzle", folder, "migration.sql"), "utf8");
  for (const statement of text.split("--> statement-breakpoint")) {
    if (statement.trim()) await client.exec(statement);
  }
}

async function rows<T>(query: string): Promise<T[]> {
  return (await client.query<T>(query)).rows;
}

beforeAll(async () => {
  // Every migration before `orgs`, in a folder of their own.
  for (const folder of readdirSync("drizzle")) {
    if (folder < ORGS) cpSync(join("drizzle", folder), join(before, folder), { recursive: true });
  }
  await migrate(drizzle({ client }), { migrationsFolder: before });

  // The business as it was: two admins (the oldest first), a customer contact, and customers.
  await client.exec(`
    insert into customer (id, name) values ('c1', 'Kund Ett AB'), ('c2', 'Kund Två AB');
    insert into "user" (id, name, email, role, customer_id, created_at) values
      ('anna', 'Anna', 'anna@example.se', 'admin', null, '2026-01-01'),
      ('bo', 'Bo', 'bo@example.se', 'admin', null, '2026-03-01'),
      ('kalle', 'Kalle', 'kalle@kund.se', 'customer', 'c1', '2026-02-01');
  `);

  await runMigration(ORGS);
});

afterAll(async () => {
  await client.close();
  rmSync(before, { recursive: true, force: true });
});

describe("the orgs migration, on the data from before", () => {
  it("makes the one business the org Capace", async () => {
    expect(await rows(`select name, slug from organization`)).toEqual([
      { name: "Capace", slug: "capace" },
    ]);
  });

  it("makes the oldest admin its owner and the other admins admins, and no customer a member", async () => {
    expect(await rows(`select m.user_id, m.role from member m order by m.user_id`)).toEqual([
      { user_id: "anna", role: "owner" },
      { user_id: "bo", role: "admin" },
    ]);
  });

  it("puts every customer in Capace", async () => {
    expect(
      await rows(`
        select c.id, o.slug from customer c left join organization o on o.id = c.organization_id
        order by c.id`),
    ).toEqual([
      { id: "c1", slug: "capace" },
      { id: "c2", slug: "capace" },
    ]);
  });

  it("makes nobody a platform owner: that is set by hand, for one person", async () => {
    expect(await rows(`select id from "user" where platform_owner`)).toEqual([]);
  });
});
