import { expect, test } from "@playwright/test";

test("start page greets in Swedish, the button works, and nothing logs an error", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console.error: ${message.text()}`);
  });
  page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));

  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hej världen – Timbank");

  const button = page.getByRole("button", { name: "Kom igång" });
  await expect(button).toBeVisible();
  await expect(button).toBeEnabled();
  await button.click();

  expect(errors).toEqual([]);
});

// Headless Chromium never asks for a favicon, so a missing one only shows up as a console
// error in a real browser. Check the declared icon actually loads.
test("the declared favicon loads", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(href).toBeTruthy();
  const response = await request.get(href!);
  expect(response.ok()).toBe(true);
});
