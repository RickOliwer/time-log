import { expect, test } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { CUSTOMER } from "./test-accounts.ts";
import {
  addBankRow,
  addInvoiceRow,
  addWorkRow,
  clearCompanyData,
  companyOfUser,
  createCustomerRow,
  setMonthlyRow,
  swedishMonth,
  testNames,
} from "./test-data.ts";

// A Swedish browser, like the customers'. Playwright's default is English, and a number the server
// formats one way and the browser another is a hydration error that only shows in Swedish.
test.use({ storageState: CUSTOMER.storageState, locale: "sv-SE" });

const { uniqueName, cleanup } = testNames("portal");

// These tests share the one company the test contact belongs to, so they run one at a time, and
// each one starts from an empty company.
test.describe.configure({ mode: "serial" });

let companyId = "";
test.beforeAll(async () => {
  await cleanup();
  companyId = await companyOfUser(CUSTOMER.email);
});
// Every test in this file fails on a console or page error, such as a hydration mismatch.
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = watchBrowserErrors(page);
  await clearCompanyData(companyId);
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});
test.afterAll(async () => {
  await clearCompanyData(companyId);
  await cleanup();
});

test.describe("the customer portal", () => {
  test("shows the hours left, the work done and the timbanks, with prices ex moms", async ({
    page,
  }) => {
    await addBankRow(companyId, 30, "2026-01-01", 33000);
    await addWorkRow(companyId, "2026-02-01", 4, {
      minutes: 190,
      description: "Felsökning av betalflödet",
    });
    await addWorkRow(companyId, "2026-02-10", 1, {
      minutes: 45,
      description: "Möte om nästa steg",
    });

    await page.goto("/portal");

    // Exactly the time worked is drawn: 30 h - 3 h 10 min - 45 min.
    await expect(page.getByText("Kvar: 26 h 5 min av 30 h")).toBeVisible();
    const bar = page.getByRole("progressbar", { name: "Kvarvarande timmar i timbanken" });
    await expect(bar).toHaveAttribute("aria-valuenow", "87");

    const first = page.getByRole("row", { name: /Felsökning av betalflödet/ });
    await expect(first).toContainText("2026-02-01");
    await expect(first).toContainText("3 h 10 min");
    const meeting = page.getByRole("row", { name: /Möte om nästa steg/ });
    await expect(meeting).toContainText("45 min");
    const work = page
      .getByRole("table")
      .filter({ has: page.getByRole("columnheader", { name: "Utfört arbete" }) });
    await expect(work.getByRole("columnheader")).toHaveText(["Datum", "Utfört arbete", "Tid"]);

    const bank = page.getByRole("row", { name: /2026-01-01/ });
    await expect(bank).toContainText("26 h 5 min av 30 h");
    await expect(bank).toContainText(/33\s000 kr exkl\. moms/);

    // Newest work first.
    const rows = page.getByRole("row");
    await expect(rows.filter({ hasText: "Möte om nästa steg" })).toHaveCount(1);
    expect(
      await page.locator("tbody tr").evaluateAll((trs) => trs.map((tr) => tr.textContent ?? "")),
    ).toEqual([
      expect.stringContaining("Möte om nästa steg"),
      expect.stringContaining("Felsökning av betalflödet"),
      expect.stringContaining("2026-01-01"),
    ]);
  });

  test("is read-only: a customer sees no buttons to change anything", async ({ page }) => {
    await addBankRow(companyId, 10, "2026-01-01", 12000);
    await addWorkRow(companyId, "2026-02-01", 2, { description: "Något arbete" });

    await page.goto("/portal");
    await expect(page.getByText("Kvar: 8 h av 10 h")).toBeVisible();

    for (const name of [
      "Ändra",
      "Ta bort",
      "Logga tid",
      "Lägg till timbank",
      "Lägg till kontakt",
    ]) {
      await expect(page.getByRole("link", { name }), name).toHaveCount(0);
      await expect(page.getByRole("button", { name }), name).toHaveCount(0);
    }
    await expect(page.getByText("Timpris")).toHaveCount(0);
    await expect(page.getByText("Kontaktpersoner")).toHaveCount(0);
  });

  test("says when the timbank is running low and when it is used up", async ({ page }) => {
    await addBankRow(companyId, 10, "2026-01-01");
    await addWorkRow(companyId, "2026-02-01", 7, { description: "Mycket jobb" });
    await page.goto("/portal");
    await expect(page.getByText("Kvar: 3 h av 10 h")).toBeVisible();
    await expect(page.getByText("Det börjar bli lite kvar i timbanken.")).toBeVisible();

    await addWorkRow(companyId, "2026-02-02", 3, { description: "Resten" });
    await page.goto("/portal");
    await expect(page.getByText("Kvar: 0 h av 10 h")).toBeVisible();
    await expect(page.getByText("Timbanken är slut.")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
  });

  test("shows overtime that is not invoiced yet, with its price ex moms", async ({ page }) => {
    await addBankRow(companyId, 10, "2026-01-01");
    await addWorkRow(companyId, "2026-02-01", 12, { description: "Stor leverans" });

    await page.goto("/portal");

    await expect(page.getByText("Kvar: 0 h av 10 h")).toBeVisible();
    await expect(page.getByRole("status")).toContainText(
      /Utöver timbanken har vi arbetat 2 h\. Det faktureras separat: 2\s500 kr exkl\. moms\./,
    );
    await expect(page.getByRole("row", { name: /Stor leverans/ })).toContainText("2 h övertid");
  });

  test("overtime that has been invoiced is no longer announced", async ({ page }) => {
    await addBankRow(companyId, 10, "2026-01-01");
    await addWorkRow(companyId, "2026-01-20", 12, { description: "Fakturerad leverans" });
    await addInvoiceRow(companyId, 2, "2026-01-31");

    await page.goto("/portal");

    await expect(page.getByText("Kvar: 0 h av 10 h")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);
  });

  test("says so when there is no timbank yet", async ({ page }) => {
    await page.goto("/portal");

    await expect(page.getByText("Ni har ingen timbank ännu.")).toBeVisible();
    await expect(page.getByText("Ingen tid har använts ännu.")).toBeVisible();
    await expect(page.getByText("Inga timbanker ännu.")).toBeVisible();
  });

  test("never shows another company's hours, work or timbanks", async ({ page }) => {
    await addBankRow(companyId, 10, "2026-01-01", 12000);
    await addWorkRow(companyId, "2026-02-01", 2, { description: "Vårt eget arbete" });

    const other = await createCustomerRow(uniqueName("Annan kund"));
    await addBankRow(other, 99, "2026-01-05", 777_777);
    await addWorkRow(other, "2026-02-02", 5, { description: "Någon annans hemliga arbete" });

    await page.goto("/portal");

    await expect(page.getByText("Kvar: 8 h av 10 h")).toBeVisible();
    await expect(page.getByText("Vårt eget arbete")).toBeVisible();
    const text = await page.locator("body").innerText();
    for (const secret of ["Någon annans hemliga arbete", "99 h", /777\s777/, "Annan kund"]) {
      expect(text).not.toMatch(typeof secret === "string" ? new RegExp(secret) : secret);
    }
  });

  test("a monthly customer sees this month's hours and the hours saved, and only their own", async ({
    page,
  }) => {
    await setMonthlyRow(companyId, 30, 30_000, swedishMonth(-1));
    // 16 h last month: 14 h are saved for this month.
    await addWorkRow(companyId, `${swedishMonth(-1)}-10`, 16, { description: "Vår månad" });

    // Another monthly customer, with much more left, and a price that must not show.
    const other = await createCustomerRow(uniqueName("Annan månadskund"));
    await setMonthlyRow(other, 77, 123_456, swedishMonth(-3));

    await page.goto("/portal");

    await expect(page.getByText("Kvar: 44 h", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Denna månad: 30 h av 30 h · Sparat från tidigare månader: 14 h"),
    ).toBeVisible();
    await expect(
      page.getByRole("progressbar", { name: "Kvarvarande timmar denna månad" }),
    ).toHaveAttribute("aria-valuenow", "100");
    const text = await page.locator("body").innerText();
    // Nothing of the other company: its hours, its price or its name.
    for (const secret of ["77 h", /123\s456/, "Annan månadskund"]) {
      expect(text).not.toMatch(typeof secret === "string" ? new RegExp(secret) : secret);
    }
  });

  test("can't open another company's pages in the admin area, by its address", async ({ page }) => {
    const other = await createCustomerRow(uniqueName("Stängd dörr"));
    await addWorkRow(other, "2026-02-02", 5, { description: "Stängd dörr-arbete" });

    for (const path of [`/admin/kunder/${other}`, `/admin/kunder/${other}/kontakter/ny`]) {
      await page.goto(path);

      await expect(page, path).toHaveURL(/\/portal$/);
      await expect(page.getByText("Stängd dörr-arbete")).toHaveCount(0);
    }
  });

  test("fits a phone screen without sideways scrolling", async ({ page }) => {
    await addBankRow(companyId, 30, "2026-01-01", 33000);
    await addWorkRow(companyId, "2026-02-01", 4, {
      minutes: 190,
      description: "Felsökning av ett långt och komplicerat flöde mellan flera system",
    });
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/portal");
    await expect(page.getByText("Kvar: 26 h 50 min av 30 h")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
