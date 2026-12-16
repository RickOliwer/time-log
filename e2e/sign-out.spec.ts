import { expect, test } from "@playwright/test";

import { ADMIN } from "./test-accounts.ts";

// A fresh sign-in of its own: signing out ends that session on the server, and the saved sessions
// in .auth/ must stay valid for the other tests.
test("signing out ends the session: the admin area asks for a login again", async ({ page }) => {
  await page.goto("/login");
  const signIn = page.getByRole("button", { name: "Logga in" });
  await expect(signIn).toBeEnabled();
  await page.getByLabel("E-post").fill(ADMIN.email);
  await page.getByLabel("Lösenord").fill(ADMIN.password);
  await signIn.click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.getByRole("button", { name: "Logga ut" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin$/);
});
