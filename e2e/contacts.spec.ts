import { expect, test, type Page } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { insertValidMagicLink, openMagicLink } from "./magic-link.ts";
import { ADMIN } from "./test-accounts.ts";
import {
  addBankRow,
  addContactRow,
  addWorkRow,
  contactRecord,
  createCustomerRow,
  testNames,
} from "./test-data.ts";

test.use({ storageState: ADMIN.storageState });

const { uniqueName, cleanup } = testNames("kontakter");
test.beforeAll(cleanup);
test.afterAll(cleanup);

/** An address that is unique to this run, on the reserved `.test` domain. */
function uniqueEmail(label: string): string {
  return `e2e-${label}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}@kontakter.test`;
}

async function readyButton(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  await expect(button).toBeEnabled();
  return button;
}

async function addContactThroughTheForm(
  page: Page,
  customerId: string,
  name: string,
  email: string,
) {
  await page.goto(`/admin/kunder/${customerId}`);
  await page.getByRole("link", { name: "Lägg till kontakt" }).click();
  const add = await readyButton(page, "Lägg till kontakt");
  await page.getByLabel("Namn").fill(name);
  await page.getByLabel("E-postadress").fill(email);
  await add.click();
  await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
}

test.describe("a customer's contacts", () => {
  test("an admin adds a contact, who needs no password and shows in the list", async ({ page }) => {
    const errors = watchBrowserErrors(page);
    const customerId = await createCustomerRow(uniqueName("Lägger till"));
    const email = uniqueEmail("anna");

    await addContactThroughTheForm(page, customerId, "Anna Svensson", `  ${email.toUpperCase()} `);

    const row = page.getByRole("row", { name: /Anna Svensson/ });
    await expect(row).toContainText(email); // stored in lowercase
    expect(await contactRecord(email)).toEqual({
      id: expect.any(String),
      role: "customer",
      customerId,
      emailVerified: true,
      hasPassword: false,
    });
    expect(errors).toEqual([]);
  });

  test("a bad form says what is wrong in Swedish and adds nobody", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Fel"));
    await page.goto(`/admin/kunder/${customerId}/kontakter/ny`);
    const add = await readyButton(page, "Lägg till kontakt");

    await add.click();
    await expect(page.getByText("Ange namn")).toBeVisible();
    await expect(page.getByText("Ange en giltig e-postadress")).toBeVisible();

    await page.getByLabel("E-postadress").fill("inte-en-adress");
    await expect(page.getByText("Ange en giltig e-postadress")).toBeVisible();
    await expect(page).toHaveURL(/kontakter\/ny$/);
  });

  test("an address that is already in use is refused, an admin's included", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Dubbel"));
    const email = uniqueEmail("dubbel");
    await addContactRow(await createCustomerRow(uniqueName("Annan kund")), "Redan här", email);

    await page.goto(`/admin/kunder/${customerId}/kontakter/ny`);
    const add = await readyButton(page, "Lägg till kontakt");
    await page.getByLabel("Namn").fill("Dubbel");
    await page.getByLabel("E-postadress").fill(email);
    await add.click();
    await expect(page.getByRole("alert")).toHaveText("Den e-postadressen används redan.");

    await page.getByLabel("E-postadress").fill(ADMIN.email);
    await add.click();
    await expect(page.getByRole("alert")).toHaveText("Den e-postadressen används redan.");
    await expect(page).toHaveURL(/kontakter\/ny$/);
  });

  test("an admin removes a contact after confirming, and cancelling keeps them", async ({
    page,
  }) => {
    const customerId = await createCustomerRow(uniqueName("Tar bort"));
    const email = uniqueEmail("bort");
    await addContactRow(customerId, "Bo Borta", email);

    await page.goto(`/admin/kunder/${customerId}`);
    await readyButton(page, "Spara"); // the page has loaded its JavaScript
    const row = page.getByRole("row", { name: /Bo Borta/ });

    await row.getByRole("button", { name: "Ta bort" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Avbryt" }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(row).toBeVisible();
    expect(await contactRecord(email)).toBeDefined();

    await row.getByRole("button", { name: "Ta bort" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog.getByText("Ta bort kontakten?")).toBeVisible();
    await dialog.getByRole("button", { name: "Ta bort" }).click();

    await expect(page.getByRole("row", { name: /Bo Borta/ })).toHaveCount(0);
    await expect(page.getByText("Ingen kontaktperson ännu.")).toBeVisible();
    expect(await contactRecord(email)).toBeUndefined();
  });

  test("a contact only shows on their own company's page", async ({ page }) => {
    const first = await createCustomerRow(uniqueName("Första"));
    const second = await createCustomerRow(uniqueName("Andra"));
    await addContactRow(first, "Förste Kontakt", uniqueEmail("forst"));

    await page.goto(`/admin/kunder/${second}`);

    await expect(page.getByText("Ingen kontaktperson ännu.")).toBeVisible();
    await expect(page.getByText("Förste Kontakt")).toHaveCount(0);
  });

  test("a new contact signs in and sees their company, and removing them signs them out at once", async ({
    page,
    browser,
  }) => {
    const customerId = await createCustomerRow(uniqueName("Hela vägen"));
    await addBankRow(customerId, 10, "2026-01-01", 12000);
    await addWorkRow(customerId, "2026-02-01", 4, {
      minutes: 190,
      description: "Hela vägen-arbete",
    });
    const email = uniqueEmail("hela");
    await addContactThroughTheForm(page, customerId, "Hela Vägen", email);

    // The contact signs in with a link, in a browser of their own.
    // A fresh browser: without this it would inherit the admin's saved login from `test.use`.
    const contactContext = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    });
    const contactPage = await contactContext.newPage();
    await openMagicLink(contactPage, await insertValidMagicLink(email));
    await expect(contactPage).toHaveURL(/\/portal$/);
    await expect(contactPage.getByText("Kvar: 6 h av 10 h")).toBeVisible();
    // The contact sees the hours billed (3 h 10 min is 4 h), never the real time worked.
    const work = contactPage.getByRole("row", { name: /Hela vägen-arbete/ });
    await expect(work).toContainText("4 h");
    await expect(work).not.toContainText("min");

    // The admin removes them. Their next request is turned away.
    await readyButton(page, "Spara");
    await page
      .getByRole("row", { name: /Hela Vägen/ })
      .getByRole("button", { name: "Ta bort" })
      .click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Ta bort" }).click();
    // Wait for the removal itself. "No such row" would already be true while the dialog is open,
    // since a modal hides the rest of the page from the accessibility tree.
    await expect(page.getByText("Ingen kontaktperson ännu.")).toBeVisible();
    expect(await contactRecord(email)).toBeUndefined();

    await contactPage.reload();
    await expect(contactPage).toHaveURL(/\/login/);
    await contactContext.close();
  });
});
