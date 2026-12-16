import { expect, test, type Page } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { ADMIN } from "./test-accounts.ts";
import {
  addBankRow,
  addInvoiceRow,
  addWorkRow,
  createCustomerRow,
  testNames,
  whoLoggedWork,
} from "./test-data.ts";

test.use({ storageState: ADMIN.storageState });
const { uniqueName, cleanup } = testNames("tid");
test.beforeAll(cleanup);
test.afterAll(cleanup);

/** A form button is disabled until the page has loaded its JavaScript. */
async function readyButton(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  await expect(button).toBeEnabled();
  return button;
}

async function fillTime(page: Page, hours: string, minutes: string) {
  await page.getByLabel("Timmar").fill(hours);
  await page.getByLabel("Minuter").fill(minutes);
}

test.describe("logging time", () => {
  test("an admin logs time, sees every started hour billed, and the balance drops", async ({
    page,
  }) => {
    const errors = watchBrowserErrors(page);
    const customerId = await createCustomerRow(uniqueName("Loggar"));
    await addBankRow(customerId, 10, "2026-01-01");
    const description = uniqueName("Felsökning");

    await page.goto(`/admin/kunder/${customerId}`);
    await page.getByRole("link", { name: "Logga tid" }).click();
    const log = await readyButton(page, "Logga tid");
    await page.getByLabel("Datum").fill("2026-02-01");
    await fillTime(page, "3", "10");
    await expect(page.getByText("Debiteras: 4 h")).toBeVisible(); // 3 h 10 min is 4 started hours
    await page.getByLabel("Beskrivning").fill(description);
    await log.click();

    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
    await expect(page.getByText("Kvar: 6 h av 10 h")).toBeVisible();
    const row = page.getByRole("row", { name: new RegExp(description) });
    await expect(row).toContainText("2026-02-01");
    await expect(row).toContainText("3 h 10 min");
    await expect(row).toContainText("4 h");
    expect(errors).toEqual([]);

    // Who logged it comes from the session, not from the form.
    expect(await whoLoggedWork(description)).toBe(ADMIN.email);
  });

  test("the preview follows what is typed, and bills every started hour", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Förhandsvisning"));
    await page.goto(`/admin/kunder/${customerId}/tid/ny`);
    await readyButton(page, "Logga tid");

    const cases: [hours: string, minutes: string, expected: string][] = [
      ["", "", "–"],
      ["0", "0", "–"],
      ["0", "1", "1 h"],
      ["0", "59", "1 h"],
      ["1", "0", "1 h"],
      ["1", "1", "2 h"],
      ["3", "10", "4 h"],
      ["2", "", "2 h"],
      ["", "30", "1 h"],
      ["24", "0", "24 h"],
      ["abc", "0", "–"],
      ["1", "60", "–"],
    ];
    for (const [hours, minutes, expected] of cases) {
      await fillTime(page, hours, minutes);
      await expect(page.getByRole("status"), `${hours} h ${minutes} min`).toHaveText(
        `Debiteras: ${expected}`,
      );
    }
  });

  test("a bad form says what is wrong in Swedish and logs nothing", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Fel"));
    await page.goto(`/admin/kunder/${customerId}/tid/ny`);
    const log = await readyButton(page, "Logga tid");

    await page.getByLabel("Datum").fill("");
    await log.click();
    await expect(page.getByText("Ange ett giltigt datum")).toBeVisible();
    await expect(page.getByText("Ange hur länge du arbetade")).toBeVisible();
    await expect(page.getByText("Beskriv arbetet")).toBeVisible();

    await page.getByLabel("Minuter").fill("60");
    await expect(page.getByText("Minuter kan vara 0–59")).toBeVisible();
    await expect(page).toHaveURL(/tid\/ny$/);
  });

  test("work above the hours bought shows as overtime, with its price", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Övertid"));
    await addBankRow(customerId, 10, "2026-01-01");
    await addWorkRow(customerId, "2026-02-01", 12, { description: "Stor leverans" });

    await page.goto(`/admin/kunder/${customerId}`);

    const row = page.getByRole("row", { name: /Stor leverans/ });
    await expect(row).toContainText("12 h");
    await expect(row).toContainText("2 h övertid");
    await expect(
      page.getByText(/Ofakturerad övertid: 2 h \(2\s500 kr exkl\. moms\)/),
    ).toBeVisible();
  });

  test("work dated before the timbank was bought is all overtime", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Före banken"));
    await addBankRow(customerId, 10, "2026-03-01");
    await addWorkRow(customerId, "2026-02-01", 2, { description: "Före köpet" });

    await page.goto(`/admin/kunder/${customerId}`);

    await expect(page.getByRole("row", { name: /Före köpet/ })).toContainText("2 h övertid");
    await expect(page.getByText("Kvar: 10 h av 10 h")).toBeVisible();
  });
});

test.describe("changing and deleting work", () => {
  test("an admin edits work, and the hours are billed again", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Ändrar"));
    await addBankRow(customerId, 10, "2026-01-01");
    await addWorkRow(customerId, "2026-02-01", 2, { description: "Första versionen" });

    await page.goto(`/admin/kunder/${customerId}`);
    await expect(page.getByText("Kvar: 8 h av 10 h")).toBeVisible();
    await page
      .getByRole("row", { name: /Första versionen/ })
      .getByRole("link", { name: "Ändra" })
      .click();
    const save = await readyButton(page, "Spara");
    await expect(page.getByLabel("Timmar")).toHaveValue("2");
    await expect(page.getByLabel("Minuter")).toHaveValue("0");
    await fillTime(page, "5", "1");
    await expect(page.getByText("Debiteras: 6 h")).toBeVisible();
    await page.getByLabel("Beskrivning").fill("Andra versionen");
    await save.click();

    await expect(page.getByText("Kvar: 4 h av 10 h")).toBeVisible();
    const row = page.getByRole("row", { name: /Andra versionen/ });
    await expect(row).toContainText("5 h 1 min");
    await expect(row).toContainText("6 h");
  });

  test("an admin deletes work after confirming, and the hours come back", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Tar bort"));
    await addBankRow(customerId, 10, "2026-01-01");
    await addWorkRow(customerId, "2026-02-01", 3, { description: "Ska bort" });

    await page.goto(`/admin/kunder/${customerId}`);
    await expect(page.getByText("Kvar: 7 h av 10 h")).toBeVisible();
    await readyButton(page, "Spara"); // the page has loaded its JavaScript
    await page
      .getByRole("row", { name: /Ska bort/ })
      .getByRole("button", { name: "Ta bort" })
      .click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByText("Ta bort arbetet?")).toBeVisible();
    await dialog.getByRole("button", { name: "Ta bort" }).click();

    await expect(page.getByRole("row", { name: /Ska bort/ })).toHaveCount(0);
    await expect(page.getByText("Kvar: 10 h av 10 h")).toBeVisible();
    await expect(page.getByText("Ingen tid loggad ännu.")).toBeVisible();
  });

  test("cancelling the delete keeps the work", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Ångrar"));
    await addBankRow(customerId, 10, "2026-01-01");
    await addWorkRow(customerId, "2026-02-01", 3, { description: "Stannar kvar" });

    await page.goto(`/admin/kunder/${customerId}`);
    await readyButton(page, "Spara");
    await page
      .getByRole("row", { name: /Stannar kvar/ })
      .getByRole("button", { name: "Ta bort" })
      .click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Avbryt" }).click();

    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page.getByRole("row", { name: /Stannar kvar/ })).toBeVisible();
    await expect(page.getByText("Kvar: 7 h av 10 h")).toBeVisible();
  });

  test("another customer's work, or an unknown id, is not found", async ({ page }) => {
    const first = await createCustomerRow(uniqueName("Första"));
    const second = await createCustomerRow(uniqueName("Andra"));
    await addBankRow(second, 10, "2026-01-01");
    const secondsWork = await addWorkRow(second, "2026-02-01", 1);

    await page.goto(`/admin/kunder/${first}/tid/${secondsWork}`);
    await expect(page.getByRole("heading", { name: "Hittades inte" })).toBeVisible();
    await expect(page.getByLabel("Timmar")).toHaveCount(0);

    await page.goto(`/admin/kunder/${first}/tid/finns-inte`);
    await expect(page.getByRole("heading", { name: "Hittades inte" })).toBeVisible();
  });
});

test.describe("the invoiced period", () => {
  test("invoiced work is locked, and no work may be logged or moved into the period", async ({
    page,
  }) => {
    const customerId = await createCustomerRow(uniqueName("Låst"));
    // 1 h bank, 2 h of work on 10 January: 1 h overtime, invoiced through 31 January.
    await addBankRow(customerId, 1, "2026-01-01");
    const locked = await addWorkRow(customerId, "2026-01-10", 2, {
      description: "Redan fakturerat",
    });
    await addInvoiceRow(customerId, 1, "2026-01-31");
    await addWorkRow(customerId, "2026-02-10", 1, { description: "Efter fakturan" });

    await page.goto(`/admin/kunder/${customerId}`);
    const lockedRow = page.getByRole("row", { name: /Redan fakturerat/ });
    await expect(lockedRow).toContainText("Fakturerad period");
    await expect(lockedRow.getByRole("link", { name: "Ändra" })).toHaveCount(0);
    await expect(lockedRow.getByRole("button", { name: "Ta bort" })).toHaveCount(0);
    const openRow = page.getByRole("row", { name: /Efter fakturan/ });
    await expect(openRow.getByRole("link", { name: "Ändra" })).toBeVisible();

    // Even by its address, locked work can't be edited.
    await page.goto(`/admin/kunder/${customerId}/tid/${locked}`);
    await expect(page.getByText("kan inte ändras")).toBeVisible();
    await expect(page.getByLabel("Timmar")).toHaveCount(0);

    // New work can't be logged inside the period, but the next day is fine.
    await page.goto(`/admin/kunder/${customerId}/tid/ny`);
    const log = await readyButton(page, "Logga tid");
    await page.getByLabel("Datum").fill("2026-01-31");
    await fillTime(page, "1", "0");
    await page.getByLabel("Beskrivning").fill("Borde nekas");
    await log.click();
    await expect(page.getByRole("alert")).toContainText(
      "redan är fakturerad (till och med 2026-01-31)",
    );
    await expect(page).toHaveURL(/tid\/ny$/);

    await page.getByLabel("Datum").fill("2026-02-01");
    await log.click();
    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
    await expect(page.getByRole("row", { name: /Borde nekas/ })).toBeVisible();

    // Work after the period can't be moved into it either.
    await page
      .getByRole("row", { name: /Efter fakturan/ })
      .getByRole("link", { name: "Ändra" })
      .click();
    const save = await readyButton(page, "Spara");
    await page.getByLabel("Datum").fill("2026-01-20");
    await save.click();
    await expect(page.getByRole("alert")).toContainText("redan är fakturerad");
    await expect(page).toHaveURL(/\/tid\//);
  });
});
