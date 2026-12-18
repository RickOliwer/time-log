import { expect, test } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { ADMIN, CUSTOMER } from "./test-accounts.ts";
import { createCustomerRow, testNames } from "./test-data.ts";

test.describe("admin navigation", () => {
  test.use({ storageState: ADMIN.storageState });
  const { uniqueName, cleanup } = testNames("navigation");
  test.afterAll(cleanup);
  test("jumps to work and back to the selected customer overview", async ({ page }) => {
    const errors = watchBrowserErrors(page);
    await page.setViewportSize({ width: 1280, height: 500 });
    const name = uniqueName("Navigering");
    const customerId = await createCustomerRow(name);
    await page.goto(`/admin/kunder/${customerId}`);
    const menu = page.getByRole("navigation");
    await menu.getByRole("link", { name: "Arbetad tid" }).click();
    await expect(page.getByRole("link", { name: "Logga tid" })).toBeInViewport();
    await menu.getByRole("link", { name: "Översikt" }).click();
    await expect(page.getByRole("heading", { name })).toBeInViewport();
    expect(errors).toEqual([]);
  });

  test("opens the dashboard and returns to the list from customer creation", async ({ page }) => {
    const errors = watchBrowserErrors(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Kom igång" }).click();
    const menu = page.getByRole("navigation", { name: "Huvudmeny" });
    await menu.getByRole("link", { name: "Skapa kund" }).click();
    await expect(page).toHaveURL(/\/admin\/kunder\/ny$/);
    await menu.getByRole("link", { name: "Kunder" }).click();
    await expect(page.getByRole("heading", { name: "Kunder" })).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("mobile customer navigation", () => {
  test.use({ storageState: CUSTOMER.storageState, viewport: { width: 390, height: 844 } });

  test("jumps to work history and closes the menu", async ({ page }) => {
    const errors = watchBrowserErrors(page);
    await page.goto("/portal");
    const toggle = page.getByRole("button", { name: "Meny" });
    await toggle.click();
    const menu = page.getByRole("navigation");
    await expect(menu.getByRole("link", { name: "Kunder" })).toHaveCount(0);
    await menu.getByRole("link", { name: "Utfört arbete" }).click();
    await expect(page).toHaveURL(/\/portal#arbete$/);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(
      page.getByRole("main").getByText("Utfört arbete", { exact: true }).first(),
    ).toBeInViewport();
    expect(errors).toEqual([]);
  });
});
