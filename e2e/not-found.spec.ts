import { expect, test } from "@playwright/test";

test("an address that matches no page shows a Swedish not-found page with a way home", async ({
  page,
}) => {
  const response = await page.goto("/det-har-finns-inte");

  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Sidan hittades inte" })).toBeVisible();
  await page.getByRole("link", { name: "Till startsidan" }).click();
  await expect(page).toHaveURL("/");
});

test("the same goes for a deep address nobody can reach", async ({ page }) => {
  await page.goto("/admin-finns-inte/alls/inte");

  await expect(page.getByRole("heading", { name: "Sidan hittades inte" })).toBeVisible();
});
