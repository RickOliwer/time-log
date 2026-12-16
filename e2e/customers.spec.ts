import { expect, test, type Page } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { ADMIN } from "./test-accounts.ts";
import {
  addBankRow,
  addInvoiceRow,
  addWorkRow,
  createCustomerRow,
  testNames,
} from "./test-data.ts";

test.use({ storageState: ADMIN.storageState });
const { prefix, uniqueName, cleanup } = testNames("kunder");
test.beforeAll(cleanup);
test.afterAll(cleanup);

/** A form button is disabled until the page has loaded its JavaScript. */
async function readyButton(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  await expect(button).toBeEnabled();
  return button;
}

test.describe("customers", () => {
  test("an admin creates a customer, and finds it in the list", async ({ page }) => {
    const errors = watchBrowserErrors(page);
    const name = uniqueName("Ny kund");

    await page.goto("/admin");
    await page.getByRole("link", { name: "Ny kund" }).click();
    await expect(page).toHaveURL(/\/admin\/kunder\/ny$/);

    const create = await readyButton(page, "Skapa kund");
    await page.getByLabel("Namn").fill(name);
    await page.getByLabel("Organisationsnummer (valfritt)").fill("556677-8899");
    await create.click();

    await expect(page.getByRole("heading", { name })).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/kunder\/[\w-]+$/);
    await expect(page.getByText("Ingen timbank ännu.").first()).toBeVisible();
    await expect(page.getByLabel("Timpris vid övertid (kr)")).toHaveValue("1250");

    await page.getByRole("link", { name: "← Alla kunder" }).click();
    const row = page.getByRole("row", { name: new RegExp(name) });
    await expect(row).toContainText("556677-8899");
    await expect(row).toContainText("Ingen timbank");
    expect(errors).toEqual([]);
  });

  test("a bad form says what is wrong in Swedish and creates nothing", async ({ page }) => {
    await page.goto("/admin/kunder/ny");
    const create = await readyButton(page, "Skapa kund");

    await create.click();
    await expect(page.getByText("Ange kundens namn")).toBeVisible();

    await page.getByLabel("Namn").fill(uniqueName("Aldrig skapad"));
    await page.getByLabel("Timpris vid övertid (kr)").fill("12,5");
    await page.getByLabel("Varna när det är så här få timmar kvar").fill("-1");
    await create.click();

    await expect(page.getByText("Ange timpriset i hela kronor")).toBeVisible();
    await expect(page.getByText("Ange gränsen i hela timmar")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/kunder\/ny$/);
  });

  test("the details can be edited and the list shows the change", async ({ page }) => {
    const name = uniqueName("Ändras");
    const customerId = await createCustomerRow(name);

    await page.goto(`/admin/kunder/${customerId}`);
    const save = await readyButton(page, "Spara");
    const renamed = `${name} AB`;
    await page.getByLabel("Namn").fill(renamed);
    await page.getByLabel("Timpris vid övertid (kr)").fill("1400");
    await save.click();

    await expect(page.getByText("Sparat.")).toBeVisible();
    await expect(page.getByRole("heading", { name: renamed })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel("Timpris vid övertid (kr)")).toHaveValue("1400");
  });

  test("the list shows hours left and a status for each customer", async ({ page }) => {
    const fine = await createCustomerRow(uniqueName("Ordning"));
    const low = await createCustomerRow(uniqueName("Låg"), { thresholdHours: 5 });
    const empty = await createCustomerRow(uniqueName("Slut"));
    const over = await createCustomerRow(uniqueName("Övertid"), { hourlyRateSek: 1250 });
    const names = new Map<string, string>();
    for (const [label, id] of [
      ["Ordning", fine],
      ["Låg", low],
      ["Slut", empty],
      ["Övertid", over],
    ] as const) {
      await addBankRow(id, 10, "2026-01-01");
      names.set(label, id);
    }
    await addWorkRow(fine, "2026-02-01", 3); // 7 left
    await addWorkRow(low, "2026-02-01", 6); // 4 left, at or below the threshold of 5
    await addWorkRow(empty, "2026-02-01", 10); // 0 left
    await addWorkRow(over, "2026-02-01", 13); // 3 hours over

    await page.goto("/admin");

    const rowFor = (label: string) =>
      page.getByRole("row", { name: new RegExp(`${prefix}${label} `) });
    await expect(rowFor("Ordning")).toContainText("7 h av 10 h");
    await expect(rowFor("Ordning")).toContainText("I ordning");
    await expect(rowFor("Låg")).toContainText("4 h av 10 h");
    await expect(rowFor("Låg")).toContainText("Låg");
    await expect(rowFor("Slut")).toContainText("0 h av 10 h");
    await expect(rowFor("Slut")).toContainText("Slut");
    await expect(rowFor("Övertid")).toContainText("Övertid");
    await expect(rowFor("Övertid")).toContainText(/3 h · 3\s750 kr exkl\. moms/);
  });

  test("an unknown customer, or another customer's timbank, is not found", async ({ page }) => {
    const first = await createCustomerRow(uniqueName("Första"));
    const second = await createCustomerRow(uniqueName("Andra"));
    const secondsBank = await addBankRow(second, 10, "2026-01-01");

    await page.goto("/admin/kunder/finns-inte");
    await expect(page.getByRole("heading", { name: "Hittades inte" })).toBeVisible();

    // The right bank id under the wrong customer must not open it.
    await page.goto(`/admin/kunder/${first}/timbanker/${secondsBank}`);
    await expect(page.getByRole("heading", { name: "Hittades inte" })).toBeVisible();
    await expect(page.getByLabel("Antal timmar")).toHaveCount(0);
  });
});

test.describe("timbanks", () => {
  test("an admin adds a timbank, changes it, and deletes it", async ({ page }) => {
    const errors = watchBrowserErrors(page);
    const name = uniqueName("Timbank");
    const customerId = await createCustomerRow(name);

    await page.goto(`/admin/kunder/${customerId}`);
    await page.getByRole("link", { name: "Lägg till timbank" }).click();
    const add = await readyButton(page, "Lägg till timbank");
    await page.getByLabel("Antal timmar").fill("30");
    await page.getByLabel("Pris (kr)").fill("33750");
    await page.getByLabel("Inköpsdatum").fill("2026-03-01");
    await page.getByLabel("Anteckning (valfritt)").fill("Vårens bank");
    await add.click();

    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
    await expect(page.getByText("Kvar: 30 h av 30 h")).toBeVisible();
    const bankRow = page.getByRole("row", { name: /Vårens bank/ });
    await expect(bankRow).toContainText("2026-03-01");
    await expect(bankRow).toContainText(/33\s750 kr exkl\. moms/);

    await bankRow.getByRole("link", { name: "Ändra" }).click();
    const save = await readyButton(page, "Spara");
    await expect(page.getByLabel("Antal timmar")).toHaveValue("30");
    await page.getByLabel("Antal timmar").fill("40");
    await save.click();
    await expect(page.getByText("Kvar: 40 h av 40 h")).toBeVisible();

    await page
      .getByRole("row", { name: /Vårens bank/ })
      .getByRole("button", { name: "Ta bort" })
      .click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByText("Ta bort timbanken?")).toBeVisible();
    await dialog.getByRole("button", { name: "Ta bort" }).click();

    await expect(page.getByRole("row", { name: /Vårens bank/ })).toHaveCount(0);
    await expect(page.getByText("Ingen timbank ännu.").first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("cancelling the delete keeps the timbank", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Ångrar"));
    await addBankRow(customerId, 12, "2026-02-01");

    await page.goto(`/admin/kunder/${customerId}`);
    await readyButton(page, "Spara"); // the page has loaded its JavaScript
    await page.getByRole("button", { name: "Ta bort" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Avbryt" }).click();

    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(page.getByText("Kvar: 12 h av 12 h")).toBeVisible();
  });

  test("a bad timbank form says what is wrong in Swedish", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Fel"));
    await page.goto(`/admin/kunder/${customerId}/timbanker/ny`);
    const add = await readyButton(page, "Lägg till timbank");

    await page.getByLabel("Antal timmar").fill("0");
    await page.getByLabel("Pris (kr)").fill("");
    await page.getByLabel("Inköpsdatum").fill("");
    await add.click();

    await expect(page.getByText("Timbanken måste ha minst 1 timme")).toBeVisible();
    await expect(page.getByText("Ange priset i kronor")).toBeVisible();
    await expect(page.getByText("Ange ett giltigt datum")).toBeVisible();
    await expect(page).toHaveURL(/timbanker\/ny$/);
  });

  test("a timbank that has been used can be changed but not deleted", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Använd"));
    await addBankRow(customerId, 10, "2026-01-01");
    await addWorkRow(customerId, "2026-02-01", 2);

    await page.goto(`/admin/kunder/${customerId}`);

    const bankRow = page.getByRole("row", { name: /2026-01-01/ });
    await expect(bankRow).toContainText("8 h av 10 h");
    await expect(bankRow).toContainText("Använd");
    await expect(bankRow.getByRole("link", { name: "Ändra" })).toBeVisible();
    await expect(bankRow.getByRole("button", { name: "Ta bort" })).toHaveCount(0);
  });

  test("a timbank in an invoiced period is locked, and no new one may be dated inside it", async ({
    page,
  }) => {
    const customerId = await createCustomerRow(uniqueName("Fakturerad"));
    // 1 h bank, 2 h of work on 10 January: 1 h overtime, invoiced through 31 January.
    const lockedBank = await addBankRow(customerId, 1, "2026-01-01");
    await addWorkRow(customerId, "2026-01-10", 2);
    await addInvoiceRow(customerId, 1, "2026-01-31");

    await page.goto(`/admin/kunder/${customerId}`);
    const bankRow = page.getByRole("row", { name: /2026-01-01/ });
    await expect(bankRow).toContainText("Fakturerad period");
    await expect(bankRow.getByRole("link", { name: "Ändra" })).toHaveCount(0);
    await expect(bankRow.getByRole("button", { name: "Ta bort" })).toHaveCount(0);

    // Even by its address, the locked bank can't be edited.
    await page.goto(`/admin/kunder/${customerId}/timbanker/${lockedBank}`);
    await expect(page.getByText("kan inte ändras")).toBeVisible();
    await expect(page.getByLabel("Antal timmar")).toHaveCount(0);

    await page.goto(`/admin/kunder/${customerId}/timbanker/ny`);
    const add = await readyButton(page, "Lägg till timbank");
    await page.getByLabel("Antal timmar").fill("10");
    await page.getByLabel("Pris (kr)").fill("10000");
    await page.getByLabel("Inköpsdatum").fill("2026-01-31");
    await add.click();

    await expect(page.getByRole("alert")).toContainText(
      "redan är fakturerad (till och med 2026-01-31)",
    );
    await expect(page).toHaveURL(/timbanker\/ny$/);

    // The day after is fine.
    await page.getByLabel("Inköpsdatum").fill("2026-02-01");
    await add.click();
    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
    await expect(page.getByRole("row", { name: /2026-02-01/ })).toContainText("10 h av 10 h");
  });
});
