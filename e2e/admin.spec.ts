import { expect, test } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { ADMIN } from "./test-accounts.ts";

const ORIGIN = "http://localhost:3000";

test.describe("signed in as an admin", () => {
  test.use({ storageState: ADMIN.storageState });

  test("sees the admin area, with their name, and nothing logs an error", async ({ page }) => {
    const errors = watchBrowserErrors(page);

    await page.goto("/admin");

    await expect(page.getByRole("heading", { name: "Kunder" })).toBeVisible();
    await expect(page.getByText("Testadmin")).toBeVisible();
    await expect(page.getByRole("button", { name: "Logga ut" })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("is sent from the customer portal back to the admin area", async ({ page }) => {
    await page.goto("/portal");

    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByText("Här kommer du snart se")).toHaveCount(0);
  });

  test("skips the login form when already signed in", async ({ page }) => {
    await page.goto("/login");

    await expect(page).toHaveURL(/\/admin$/);
  });

  test("goes back to the page they asked for, but never to another site", async ({ page }) => {
    await page.goto("/login?redirect=https%3A%2F%2Fevil.example%2Fadmin");

    await expect(page).toHaveURL(/\/admin$/);
  });

  test("can use the admin API, which is what turns the customer away", async ({ request }) => {
    const response = await request.get("/api/auth/admin/list-users?limit=1", {
      headers: { origin: ORIGIN },
    });

    expect(response.status()).toBe(200);
  });
});
