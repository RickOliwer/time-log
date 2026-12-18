import { expect, test, type Page } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { ADMIN } from "./test-accounts.ts";
import {
  addInvoiceRow,
  addWorkRow,
  createCustomerRow,
  setMonthlyRow,
  swedishMonth,
  testNames,
} from "./test-data.ts";

const { uniqueName, cleanup } = testNames("manad");
test.beforeAll(cleanup);
test.afterAll(cleanup);
test.use({ storageState: ADMIN.storageState });

/** A form button is disabled until the page has loaded its JavaScript. */
async function readyButton(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  await expect(button).toBeEnabled();
  return button;
}

test.describe("the monthly timbank", () => {
  test("an admin starts a monthly timbank, and every month from the start gets its own", async ({
    page,
  }) => {
    const errors = watchBrowserErrors(page);
    const customerId = await createCustomerRow(uniqueName("Startar"));
    const start = swedishMonth(-2);

    await page.goto(`/admin/kunder/${customerId}`);
    await expect(page.getByText("Ingen. Timbankerna läggs till för hand.")).toBeVisible();
    await page.getByRole("link", { name: "Starta månadstimbank" }).click();

    const save = await readyButton(page, "Starta månadstimbank");
    // 30 h is the suggestion: 20 % off 1 250 kr.
    await expect(page.getByLabel("Timmar i månaden")).toHaveValue("30");
    await expect(page.getByLabel("Pris per månad (kr)")).toHaveValue("30000");

    // Fewer hours: the ordinary rate, and the form says why.
    await page.getByLabel("Timmar i månaden").fill("20");
    await expect(page.getByLabel("Pris per månad (kr)")).toHaveValue("25000");
    await expect(page.getByText(/Under 30 h i månaden: ordinarie timpris/)).toBeVisible();
    await page.getByLabel("Timmar i månaden").fill("30");
    await expect(page.getByLabel("Pris per månad (kr)")).toHaveValue("30000");
    await expect(page.getByText(/30 h eller mer i månaden: 20 % rabatt/)).toBeVisible();

    await page.getByLabel("Från och med månad").fill(start);
    await save.click();

    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
    await expect(
      page.getByText(`30 h i månaden för 30 000 kr exkl. moms, från ${start}.`, { exact: false }),
    ).toBeVisible();
    // Three months so far, each its own timbank, and the unused hours add up.
    for (const month of [swedishMonth(-2), swedishMonth(-1), swedishMonth(0)]) {
      await expect(
        page.getByRole("row", { name: new RegExp(`Månadstimbank ${month}`) }),
      ).toBeVisible();
    }
    await expect(page.getByText("Kvar: 90 h", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Denna månad: 30 h av 30 h · Sparat från tidigare månader: 60 h"),
    ).toBeVisible();

    // A month the monthly timbank covers can be edited, but not deleted: it would come back.
    const thisMonth = page.getByRole("row", {
      name: new RegExp(`Månadstimbank ${swedishMonth(0)}`),
    });
    await expect(thisMonth.getByRole("link", { name: "Ändra" })).toBeVisible();
    await expect(thisMonth.getByRole("button", { name: "Ta bort" })).toHaveCount(0);

    // Reloading makes no second timbank for any month.
    await page.reload();
    await expect(page.getByRole("row", { name: /Månadstimbank/ })).toHaveCount(3);
    expect(errors).toEqual([]);
  });

  test("hours not used one month are spent first the next month", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Sparar"));
    await setMonthlyRow(customerId, 30, 30_000, swedishMonth(-1));
    // 16 h last month: 14 h are saved, and they go before this month's 30 h.
    await addWorkRow(customerId, `${swedishMonth(-1)}-10`, 16, { description: "Förra månaden" });
    await addWorkRow(customerId, `${swedishMonth(0)}-01`, 4, { description: "Den här månaden" });

    await page.goto(`/admin/kunder/${customerId}`);

    await expect(page.getByText("Kvar: 40 h", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Denna månad: 30 h av 30 h · Sparat från tidigare månader: 10 h"),
    ).toBeVisible();
  });

  test("the start month can't be inside an invoiced period", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Låst"));
    await addWorkRow(customerId, `${swedishMonth(-1)}-05`, 2, { description: "Övertid" });
    await addInvoiceRow(customerId, 2, `${swedishMonth(-1)}-28`);

    await page.goto(`/admin/kunder/${customerId}/manadstimbank`);
    const save = await readyButton(page, "Starta månadstimbank");
    await page.getByLabel("Från och med månad").fill(swedishMonth(-1));
    await save.click();

    await expect(page.getByText(/Övertiden är redan fakturerad till och med/)).toBeVisible();
    await expect(page).toHaveURL(/manadstimbank$/);

    await page.getByLabel("Från och med månad").fill(swedishMonth(0));
    await page.getByRole("button", { name: "Starta månadstimbank" }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
  });

  test("a bad month or hours say what is wrong, in Swedish", async ({ page }) => {
    const customerId = await createCustomerRow(uniqueName("Fel"));
    await page.goto(`/admin/kunder/${customerId}/manadstimbank`);
    await readyButton(page, "Starta månadstimbank");

    await page.getByLabel("Timmar i månaden").fill("0");
    await expect(page.getByText("Minst 1 timme i månaden")).toBeVisible();
    await page.getByLabel("Pris per månad (kr)").fill("");
    await expect(page.getByText("Ange priset per månad i kronor")).toBeVisible();
  });

  test("an admin changes and then stops the monthly timbank, and its timbanks stay", async ({
    page,
  }) => {
    const customerId = await createCustomerRow(uniqueName("Stänger"));
    await setMonthlyRow(customerId, 30, 30_000, swedishMonth(0));

    await page.goto(`/admin/kunder/${customerId}`);
    await page.getByRole("link", { name: "Ändra månadstimbank" }).click();
    const save = await readyButton(page, "Spara");
    await expect(page.getByLabel("Timmar i månaden")).toHaveValue("30");
    await page.getByLabel("Timmar i månaden").fill("40");
    await save.click();
    await expect(page.getByText(/40 h i månaden för 40\s000 kr exkl\. moms/)).toBeVisible();
    // This month already had its timbank, so it keeps its 30 h.
    await expect(
      page.getByRole("row", { name: new RegExp(`Månadstimbank ${swedishMonth(0)}`) }),
    ).toContainText("30 h");

    await page.getByRole("link", { name: "Ändra månadstimbank" }).click();
    await readyButton(page, "Spara");
    await page.getByRole("button", { name: "Stäng av månadstimbanken" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Stäng av" }).click();

    await expect(page).toHaveURL(new RegExp(`/admin/kunder/${customerId}$`));
    await expect(page.getByText("Ingen. Timbankerna läggs till för hand.")).toBeVisible();
    const kept = page.getByRole("row", { name: new RegExp(`Månadstimbank ${swedishMonth(0)}`) });
    await expect(kept).toBeVisible();
    // Off now, so an unused month's timbank can go like any other.
    await expect(kept.getByRole("button", { name: "Ta bort" })).toBeVisible();
  });
});
