import { expect, test, type Page } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { ADMIN, CUSTOMER } from "./test-accounts.ts";
import {
  addBankRow,
  addInvoiceRow,
  addWorkRow,
  alertRecords,
  alertsContacts,
  createCustomerRow,
  invoiceRecords,
  testNames,
} from "./test-data.ts";

const { uniqueName, cleanup } = testNames("faktura");
test.beforeAll(cleanup);
test.afterAll(cleanup);

/** A form button is disabled until the page has loaded its JavaScript. */
async function readyButton(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  await expect(button).toBeEnabled();
  return button;
}

/** 10 hours bought, then 12 h and 3 h worked: 2 h and 3 h of overtime, 5 h in all. */
async function customerWithOvertime(label: string) {
  const customerId = await createCustomerRow(uniqueName(label));
  await addBankRow(customerId, 10, "2026-01-01");
  await addWorkRow(customerId, "2026-02-01", 12, { description: "Stor leverans" });
  await addWorkRow(customerId, "2026-02-20", 3, { description: "Mer arbete" });
  return customerId;
}

test.describe("invoicing overtime", () => {
  test.use({ storageState: ADMIN.storageState });

  test("an admin invoices overtime through a date, and the work in it is locked", async ({
    page,
  }) => {
    const errors = watchBrowserErrors(page);
    const customerId = await customerWithOvertime("Fakturerar");

    await page.goto(`/admin/kunder/${customerId}`);
    await expect(
      page.getByText(/Ofakturerad övertid: 5 h \(6\s250 kr exkl\. moms\)/),
    ).toBeVisible();
    await expect(page.getByText("Ingen övertid är fakturerad ännu.")).toBeVisible();

    await page.getByRole("link", { name: "Fakturera övertid" }).click();
    const mark = await readyButton(page, "Markera som fakturerad");
    // The preview starts with everything that is not invoiced, through today.
    await expect(page.getByRole("status")).toContainText(/5 h × 1\s250 kr = 6\s250 kr exkl\. moms/);
    await expect(page.getByRole("row", { name: /Stor leverans/ })).toContainText("2 h");
    await expect(page.getByRole("row", { name: /Mer arbete/ })).toContainText("3 h");

    // An earlier date shows only what it would cover.
    await page.getByLabel("Fakturera övertid till och med").fill("2026-02-10");
    await expect(page).toHaveURL(/through=2026-02-10/);
    await expect(page.getByRole("status")).toContainText(/2 h × 1\s250 kr = 2\s500 kr exkl\. moms/);
    await expect(page.getByRole("row", { name: /Stor leverans/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /Mer arbete/ })).toHaveCount(0);

    await page.getByLabel("Fakturanummer (valfritt)").fill("F-1042");
    await mark.click();

    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
    const invoiceRow = page.getByRole("row", { name: /2026-02-10/ });
    await expect(invoiceRow).toContainText("2 h");
    await expect(invoiceRow).toContainText(/2\s500 kr/);
    await expect(invoiceRow).toContainText("F-1042");
    // Only the 3 h after the invoiced date are left to invoice.
    await expect(
      page.getByText(/Ofakturerad övertid: 3 h \(3\s750 kr exkl\. moms\)/),
    ).toBeVisible();
    expect(errors).toEqual([]);

    // The invoice keeps the rate it was made at.
    expect(await invoiceRecords(customerId)).toEqual([
      expect.objectContaining({
        minutes: 120,
        rateSek: 1250,
        amountSek: 2500,
        invoiceRef: "F-1042",
        invoicedThrough: "2026-02-10",
      }),
    ]);

    // The work it covers is locked: no change or delete, and a note says why.
    const locked = page.getByRole("row", { name: /Stor leverans/ });
    await expect(locked).toContainText("Fakturerad period");
    await expect(locked.getByRole("link", { name: "Ändra" })).toHaveCount(0);
    await expect(locked.getByRole("button", { name: "Ta bort" })).toHaveCount(0);
    // The work after it can still be changed.
    await expect(
      page.getByRole("row", { name: /Mer arbete/ }).getByRole("link", { name: "Ändra" }),
    ).toBeVisible();
  });

  test("the invoice number is optional", async ({ page }) => {
    const customerId = await customerWithOvertime("Utan nummer");

    await page.goto(`/admin/kunder/${customerId}/fakturor/ny`);
    await (await readyButton(page, "Markera som fakturerad")).click();

    await expect(page.getByRole("row", { name: /Ladda ner CSV/ })).toContainText("5 h");
    expect((await invoiceRecords(customerId))[0]).toMatchObject({ minutes: 300, invoiceRef: null });
    await expect(page.getByText(/Ofakturerad övertid/)).toHaveCount(0);
  });

  test("a second invoice covers only the overtime after the first", async ({ page }) => {
    const customerId = await customerWithOvertime("Två fakturor");
    await addInvoiceRow(customerId, 2, "2026-02-10");

    await page.goto(`/admin/kunder/${customerId}/fakturor/ny`);
    await readyButton(page, "Markera som fakturerad");
    await expect(page.getByRole("status")).toContainText(/3 h × 1\s250 kr = 3\s750 kr exkl\. moms/);
    await expect(page.getByRole("row", { name: /Stor leverans/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Markera som fakturerad" }).click();

    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
    expect((await invoiceRecords(customerId)).map((invoice) => invoice.minutes)).toEqual([
      120, 180,
    ]);
    await expect(page.getByText(/Ofakturerad övertid/)).toHaveCount(0);
  });

  test("the button stays off, with the reason, when there is nothing to invoice", async ({
    page,
  }) => {
    const customerId = await customerWithOvertime("Inget kvar");
    await addInvoiceRow(customerId, 2, "2026-02-10");

    // Start where there is overtime left to invoice: the enabled button shows that the page has
    // loaded its JavaScript, so the dates typed next are noticed.
    await page.goto(`/admin/kunder/${customerId}/fakturor/ny`);
    await readyButton(page, "Markera som fakturerad");
    const date = page.getByLabel("Fakturera övertid till och med");
    const markButton = page.getByRole("button", { name: "Markera som fakturerad" });

    await date.fill("2026-02-05");
    await expect(page.getByRole("status")).toHaveText(
      "Övertiden är redan fakturerad till och med 2026-02-10. Välj ett senare datum.",
    );
    await expect(markButton).toBeDisabled();

    await date.fill("2099-01-01");
    await expect(page.getByRole("status")).toHaveText(
      "Du kan inte fakturera framåt i tiden. Välj ett datum till och med i dag.",
    );
    await expect(markButton).toBeDisabled();

    // A customer without overtime at all.
    const empty = await createCustomerRow(uniqueName("Ingen övertid"));
    await addBankRow(empty, 10, "2026-01-01");
    await addWorkRow(empty, "2026-02-01", 4);
    await page.goto(`/admin/kunder/${empty}/fakturor/ny`);
    await expect(page.getByRole("status")).toHaveText(
      "Det finns ingen övertid att fakturera till och med det datumet.",
    );
    await expect(page.getByRole("button", { name: "Markera som fakturerad" })).toBeDisabled();
  });

  test("a bad date in the address falls back to today, and a bad one typed is refused", async ({
    page,
  }) => {
    const customerId = await customerWithOvertime("Fel datum");

    await page.goto(`/admin/kunder/${customerId}/fakturor/ny?through=igår`);
    await expect(page.getByRole("status")).toContainText(/5 h × 1\s250 kr/);
    await readyButton(page, "Markera som fakturerad");

    await page.getByLabel("Fakturera övertid till och med").fill("");
    const invoiceRef = page.getByLabel("Fakturanummer (valfritt)");
    await invoiceRef.fill("x".repeat(61));
    await invoiceRef.blur();
    await expect(page.getByText("Fakturanumret får vara högst 60 tecken")).toBeVisible();
  });

  test("an admin downloads the basis as CSV, and it matches the invoice", async ({ page }) => {
    const customerId = await customerWithOvertime("CSV");
    await addWorkRow(customerId, "2026-02-25", 1, { description: '=HYPERLINK("http://x")' });
    await addInvoiceRow(customerId, 2, "2026-02-10");
    await page.goto(`/admin/kunder/${customerId}`);

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Ladda ner CSV för övertid till och med 2026-02-10" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("overtid-2026-02-10.csv");

    const [{ id }] = await invoiceRecords(customerId);
    const response = await page.request.get(`/api/fakturor/${customerId}/${id}/csv`);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("text/csv; charset=utf-8");
    expect(response.headers()["cache-control"]).toContain("no-store");
    const body = await response.text();
    expect(body).toBe(
      "﻿" +
        [
          "Datum;Beskrivning;Övertid;Debiterade minuter;Timpris (kr exkl. moms);Belopp (kr exkl. moms)",
          "2026-02-01;Stor leverans;2 h;120;1250;2500",
          "Summa;;2 h;120;;2500",
          "",
        ].join("\r\n"),
    );
  });

  test("the CSV of a later invoice holds only its own period, and a formula stays text", async ({
    page,
  }) => {
    const customerId = await customerWithOvertime("CSV period");
    await addWorkRow(customerId, "2026-02-25", 1, { description: '=HYPERLINK("http://x")' });
    await addInvoiceRow(customerId, 2, "2026-02-10");
    await addInvoiceRow(customerId, 4, "2026-02-28");
    const [, second] = await invoiceRecords(customerId);

    const response = await page.request.get(`/api/fakturor/${customerId}/${second?.id}/csv`);
    const body = await response.text();

    expect(body).toContain("2026-02-20;Mer arbete;3 h;180;1250;3750");
    // Quoted, because it holds quotes: the apostrophe keeps a spreadsheet from running it.
    expect(body).toContain('2026-02-25;"\'=HYPERLINK(""http://x"")";1 h;60;1250;1250');
    expect(body).not.toContain("Stor leverans");
    expect(body).toContain("Summa;;4 h;240;;5000");
  });

  test("an invoice can't be fetched through another customer, or when it doesn't exist", async ({
    page,
  }) => {
    const first = await customerWithOvertime("Första");
    const second = await customerWithOvertime("Andra");
    await addInvoiceRow(first, 2, "2026-02-10");
    const [invoice] = await invoiceRecords(first);

    expect((await page.request.get(`/api/fakturor/${second}/${invoice?.id}/csv`)).status()).toBe(
      404,
    );
    expect((await page.request.get(`/api/fakturor/${first}/finns-inte/csv`)).status()).toBe(404);
    expect((await page.request.get(`/api/fakturor/${first}/${invoice?.id}/csv`)).status()).toBe(
      200,
    );
  });
});

test.describe("nobody else gets at invoices", () => {
  test("a customer contact can't download a CSV or open the invoicing page", async ({
    browser,
  }) => {
    const customerId = await customerWithOvertime("Kund snokar");
    await addInvoiceRow(customerId, 2, "2026-02-10");
    const [invoice] = await invoiceRecords(customerId);

    const context = await browser.newContext({ storageState: CUSTOMER.storageState });
    try {
      const csv = await context.request.get(`/api/fakturor/${customerId}/${invoice?.id}/csv`);
      expect(csv.status()).toBe(403);
      expect(await csv.text()).not.toContain("Stor leverans");

      const page = await context.newPage();
      await page.goto(`/admin/kunder/${customerId}/fakturor/ny`);
      await expect(page).toHaveURL(/\/portal$/);
      await expect(page.getByText("Fakturera övertid")).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("someone not signed in can't download a CSV, and is sent to sign in for the page", async ({
    browser,
  }) => {
    const customerId = await customerWithOvertime("Anonym");
    await addInvoiceRow(customerId, 2, "2026-02-10");
    const [invoice] = await invoiceRecords(customerId);

    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    try {
      const csv = await context.request.get(`/api/fakturor/${customerId}/${invoice?.id}/csv`);
      expect(csv.status()).toBe(401);

      const page = await context.newPage();
      await page.goto(`/admin/kunder/${customerId}/fakturor/ny`);
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await context.close();
    }
  });
});

test.describe("low-balance alerts", () => {
  test.use({ storageState: ADMIN.storageState });

  async function logTime(page: Page, customerId: string, date: string, hours: number) {
    await page.goto(`/admin/kunder/${customerId}/tid/ny`);
    const log = await readyButton(page, "Logga tid");
    await page.getByLabel("Datum").fill(date);
    await page.getByLabel("Timmar").fill(String(hours));
    await page.getByLabel("Beskrivning").fill(`Arbete ${hours} h`);
    await log.click();
    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
  }

  test("customers are never emailed by default: the switch is off for a new customer, and can be turned on and off", async ({
    page,
  }) => {
    const errors = watchBrowserErrors(page);
    const name = uniqueName("Växel");

    await page.goto("/admin/kunder/ny");
    const create = await readyButton(page, "Skapa kund");
    await page.getByLabel("Namn").fill(name);
    const toggle = page.getByRole("switch", {
      name: "Skicka saldovarningar till kundens kontakter",
    });
    await expect(toggle).not.toBeChecked();
    await create.click();

    await expect(page.getByRole("heading", { name })).toBeVisible();
    const customerId = page.url().split("/").at(-1) ?? "";
    expect(await alertsContacts(customerId)).toBe(false);

    // The customer asks for alerts: turn it on.
    await readyButton(page, "Spara");
    await expect(toggle).not.toBeChecked();
    await toggle.click();
    await expect(toggle).toBeChecked();
    await page.getByRole("button", { name: "Spara" }).click();
    await expect(page.getByText("Sparat.")).toBeVisible();
    expect(await alertsContacts(customerId)).toBe(true);

    await page.reload();
    await readyButton(page, "Spara");
    await expect(toggle).toBeChecked();

    // And off again.
    await toggle.click();
    await page.getByRole("button", { name: "Spara" }).click();
    await expect(page.getByText("Sparat.")).toBeVisible();
    expect(await alertsContacts(customerId)).toBe(false);
    expect(errors).toEqual([]);
  });

  test("'low' is recorded when the hours cross the limit, 'empty' when they run out, each once", async ({
    page,
  }) => {
    const errors = watchBrowserErrors(page);
    const customerId = await createCustomerRow(uniqueName("Larm"), { thresholdHours: 5 });
    await addBankRow(customerId, 10, "2026-01-01");

    await logTime(page, customerId, "2026-02-01", 4); // 6 h left: above the limit
    expect(await alertRecords(customerId)).toEqual([]);

    await logTime(page, customerId, "2026-02-02", 1); // 5 h left: exactly at the limit
    expect((await alertRecords(customerId)).map((alert) => alert.kind)).toEqual(["low"]);

    await logTime(page, customerId, "2026-02-03", 2); // 3 h left: already told
    expect((await alertRecords(customerId)).map((alert) => alert.kind)).toEqual(["low"]);

    await logTime(page, customerId, "2026-02-04", 3); // 0 h left
    expect((await alertRecords(customerId)).map((alert) => alert.kind).sort()).toEqual([
      "empty",
      "low",
    ]);

    await logTime(page, customerId, "2026-02-05", 2); // overtime: no third alert
    expect(await alertRecords(customerId)).toHaveLength(2);
    expect(errors).toEqual([]);
  });

  test("running straight out sends 'empty' and not 'low'", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Rakt ut"), { thresholdHours: 5 });
    await addBankRow(customerId, 10, "2026-01-01");

    await logTime(page, customerId, "2026-02-01", 10);

    expect((await alertRecords(customerId)).map((alert) => alert.kind)).toEqual(["empty"]);
  });

  test("a customer with a limit of 0 is only told when the hours run out", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Gräns noll"), { thresholdHours: 0 });
    await addBankRow(customerId, 10, "2026-01-01");

    await logTime(page, customerId, "2026-02-01", 9);
    expect(await alertRecords(customerId)).toEqual([]);

    await logTime(page, customerId, "2026-02-02", 1);
    expect((await alertRecords(customerId)).map((alert) => alert.kind)).toEqual(["empty"]);
  });

  test("changing work so the hours cross the limit also sends it", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Ändrar"), { thresholdHours: 5 });
    await addBankRow(customerId, 10, "2026-01-01");
    await addWorkRow(customerId, "2026-02-01", 2, { description: "Före ändring" }); // 8 h left

    await page.goto(`/admin/kunder/${customerId}`);
    await readyButton(page, "Spara");
    await page
      .getByRole("row", { name: /Före ändring/ })
      .getByRole("link", { name: "Ändra" })
      .click();
    const save = await readyButton(page, "Spara");
    await expect(page.getByLabel("Timmar")).toHaveValue("2"); // the edit page, not the old one
    await page.getByLabel("Timmar").fill("6"); // 4 h left
    await save.click();

    await expect(page.getByText("Kvar: 4 h av 10 h")).toBeVisible();
    expect((await alertRecords(customerId)).map((alert) => alert.kind)).toEqual(["low"]);
  });

  test("deleting work, or logging work that stays above the limit, sends nothing", async ({
    page,
  }) => {
    const customerId = await createCustomerRow(uniqueName("Tyst"), { thresholdHours: 5 });
    await addBankRow(customerId, 10, "2026-01-01");
    await addWorkRow(customerId, "2026-02-01", 8, { description: "Ska bort" }); // 2 h left, no alert row

    await page.goto(`/admin/kunder/${customerId}`);
    await readyButton(page, "Spara");
    await page
      .getByRole("row", { name: /Ska bort/ })
      .getByRole("button", { name: "Ta bort" })
      .click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Ta bort" }).click();
    await expect(page.getByText("Kvar: 10 h av 10 h")).toBeVisible();

    await logTime(page, customerId, "2026-02-02", 2); // 8 h left
    expect(await alertRecords(customerId)).toEqual([]);
  });

  test("a new timbank starts the counting again", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Ny bank"), { thresholdHours: 5 });
    const firstBank = await addBankRow(customerId, 10, "2026-01-01");

    await logTime(page, customerId, "2026-02-01", 6); // 4 h left: low for the first bank
    const secondBank = await addBankRow(customerId, 10, "2026-03-01");
    await logTime(page, customerId, "2026-03-02", 5); // 14 h -> 9 h: above the limit
    expect(await alertRecords(customerId)).toHaveLength(1);

    await logTime(page, customerId, "2026-03-03", 5); // 9 h -> 4 h: low again, for the new bank
    expect(await alertRecords(customerId)).toEqual([
      { kind: "low", timebankId: firstBank },
      { kind: "low", timebankId: secondBank },
    ]);
  });
});
