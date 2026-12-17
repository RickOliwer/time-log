import { expect, test, type Page } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { ADMIN } from "./test-accounts.ts";
import {
  addBankRow,
  addInvoiceRow,
  addWorkRow,
  createCustomerRow,
  invoiceRecords,
  testNames,
} from "./test-data.ts";

const { uniqueName, cleanup } = testNames("underlag");
test.beforeAll(cleanup);
test.afterAll(cleanup);
test.use({ storageState: ADMIN.storageState });

/** A form button is disabled until the page has loaded its JavaScript. */
async function readyButton(page: Page, name: string | RegExp) {
  const button = page.getByRole("button", { name });
  await expect(button).toBeEnabled();
  return button;
}

/**
 * A 10 h timbank, then 11 h 10 min and 2 h of work: 1 h 10 min and 2 h overtime, invoiced through
 * the end of February: 3 h 10 min at 1250 kr/h is 3 958 kr.
 */
async function invoicedCustomer(label: string, orgNr: string | undefined) {
  const customerId = await createCustomerRow(uniqueName(label), { orgNr });
  await addBankRow(customerId, 10, "2026-01-01");
  await addWorkRow(customerId, "2026-02-01", 0, {
    minutes: 11 * 60 + 10,
    description: "Stor leverans",
  });
  await addWorkRow(customerId, "2026-02-20", 2, { description: "Felsökning av betalflödet" });
  await addInvoiceRow(customerId, 0, "2026-02-28", 1250, 190);
  return customerId;
}

test.describe("the invoice basis", () => {
  test("an admin opens the basis, sends it to the invoicing address, and it shows as sent", async ({
    page,
  }) => {
    const errors = watchBrowserErrors(page);
    const customerId = await invoicedCustomer("Skickar", "556677-8899");

    await page.goto(`/admin/kunder/${customerId}`);
    const row = page.getByRole("row", { name: /2026-02-28/ });
    await expect(row).toContainText("Inte skickat");
    await row.getByRole("link", { name: "Underlag för övertid till och med 2026-02-28" }).click();

    // Everything the invoice needs: who, the org number, each piece of overtime, rate and amount.
    await expect(page.getByText("Fakturaunderlag", { exact: true })).toBeVisible();
    await expect(page.getByText("556677-8899")).toBeVisible();
    await expect(page.getByText("Övertid utöver köpt timbank")).toBeVisible();
    await expect(page.getByRole("row", { name: /Stor leverans/ })).toContainText("1 h 10 min");
    await expect(page.getByRole("row", { name: /Felsökning av betalflödet/ })).toContainText("2 h");
    await expect(
      page.getByText(/Att fakturera: 3 h 10 min × 1\s250 kr = 3\s958 kr exkl\. moms/),
    ).toBeVisible();
    await expect(page.getByText("Underlaget har inte skickats än.")).toBeVisible();

    // It asks first, and cancelling sends nothing.
    await (await readyButton(page, /^Skicka till /)).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("med CSV-filen som bilaga");
    await dialog.getByRole("button", { name: "Avbryt" }).click();
    expect((await invoiceRecords(customerId))[0]?.basisSentAt).toBeNull();

    await page.getByRole("button", { name: /^Skicka till / }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Skicka" }).click();

    await expect(page.getByText(/^Skickat till faktureringen \d{4}-\d{2}-\d{2}\.$/)).toBeVisible();
    expect((await invoiceRecords(customerId))[0]?.basisSentAt).not.toBeNull();

    // Sending again asks with the date it was already sent.
    await page.getByRole("button", { name: "Skicka igen" }).click();
    await expect(page.getByRole("alertdialog")).toContainText(
      /Det skickades redan \d{4}-\d{2}-\d{2}/,
    );
    await page.getByRole("alertdialog").getByRole("button", { name: "Avbryt" }).click();

    await page.getByRole("link", { name: /←/ }).click();
    await expect(page.getByRole("row", { name: /2026-02-28/ })).toContainText(/Skickat \d{4}-/);
    expect(errors).toEqual([]);
  });

  test("the invoice number can be added once the invoice is made, and changed or cleared", async ({
    page,
  }) => {
    const customerId = await invoicedCustomer("Fakturanummer", "556677-8899");
    const [invoice] = await invoiceRecords(customerId);
    await page.goto(`/admin/kunder/${customerId}/fakturor/${invoice?.id}`);

    const save = await readyButton(page, "Spara fakturanummer");
    await expect(page.getByLabel("Fakturanummer")).toHaveValue("");
    await page.getByLabel("Fakturanummer").fill("a".repeat(61));
    await expect(page.getByText("Fakturanumret får vara högst 60 tecken")).toBeVisible();

    await page.getByLabel("Fakturanummer").fill("F-2001");
    await save.click();
    await expect(page.getByRole("definition").filter({ hasText: "F-2001" })).toBeVisible();
    await expect.poll(async () => (await invoiceRecords(customerId))[0]?.invoiceRef).toBe("F-2001");

    await page.getByLabel("Fakturanummer").fill("");
    await page.getByRole("button", { name: "Spara fakturanummer" }).click();
    await expect.poll(async () => (await invoiceRecords(customerId))[0]?.invoiceRef).toBeNull();
  });

  test("a customer without an organisation number can't be sent yet, and the page says why", async ({
    page,
  }) => {
    const customerId = await invoicedCustomer("Utan orgnr", undefined);
    const [invoice] = await invoiceRecords(customerId);
    await page.goto(`/admin/kunder/${customerId}/fakturor/${invoice?.id}`);

    await expect(page.getByRole("alert")).toContainText("Kunden saknar organisationsnummer");
    await expect(page.getByRole("button", { name: /^Skicka/ })).toHaveCount(0);
  });

  test("an invoice can't be opened through another customer", async ({ page }) => {
    const owner = await invoicedCustomer("Ägare", "556677-8899");
    const other = await invoicedCustomer("Annan", "556677-0000");
    const [invoice] = await invoiceRecords(owner);

    await page.goto(`/admin/kunder/${other}/fakturor/${invoice?.id}`);

    await expect(page.getByText("Den här kunden eller timbanken finns inte.")).toBeVisible();
    await expect(page.getByText("556677-8899")).toHaveCount(0);
  });
});
