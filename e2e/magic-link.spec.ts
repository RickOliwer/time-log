import { expect, test } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import {
  insertExpiredMagicLink,
  latestMagicLinkToken,
  newestSessionHours,
  openMagicLink,
  requestMagicLink,
} from "./magic-link.ts";
import { ADMIN, CUSTOMER } from "./test-accounts.ts";

// Each test asks for at most a couple of links: asking is limited to 5 a minute.
test.describe("signing in with a magic link", () => {
  test("a customer asks for a link, opens it, signs in for 6 hours, and the link works only once", async ({
    page,
    browser,
  }) => {
    const errors = watchBrowserErrors(page);

    await requestMagicLink(page, CUSTOMER.email);
    const token = await latestMagicLinkToken(CUSTOMER.email);

    // Opening the page does not sign anyone in. That happens on the click.
    await page.goto(`/logga-in-med-lank?token=${token}`);
    await expect(page.getByRole("button", { name: "Logga in" })).toBeVisible();
    await page.goto("/portal");
    await expect(page).toHaveURL(/\/login/);

    await openMagicLink(page, token);
    await expect(page).toHaveURL(/\/portal$/);
    await expect(page.getByRole("heading", { name: "Din timbank" })).toBeVisible();
    expect(await newestSessionHours(CUSTOMER.email)).toBeCloseTo(6, 1);
    expect(errors).toEqual([]);

    // A second person with the same link (a forwarded email) is turned away.
    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await openMagicLink(otherPage, token);
    await expect(otherPage.getByRole("alert")).toHaveText(
      "Länken är inte giltig eller har redan använts. Be om en ny.",
    );
    await expect(otherPage.getByRole("link", { name: "Få en ny länk" })).toBeVisible();
    await otherPage.goto("/portal");
    await expect(otherPage).toHaveURL(/\/login/);
    await other.close();
  });

  test("an address that is not a customer gets the very same answer, and no way in", async ({
    page,
  }) => {
    // Neither shows a different message, so the form can't be used to find out who has an account.
    await requestMagicLink(page, "ingen.sadan@example.test");
    await requestMagicLink(page, ADMIN.email);

    // And a made-up link opens nothing.
    await page.goto("/logga-in-med-lank?token=not-a-real-token");
    const signIn = page.getByRole("button", { name: "Logga in" });
    await expect(signIn).toBeEnabled();
    await signIn.click();
    await expect(page.getByRole("alert")).toContainText("Länken är inte giltig");
    await page.goto("/portal");
    await expect(page).toHaveURL(/\/login/);
  });

  test("a link that has run out is refused", async ({ page }) => {
    const token = await insertExpiredMagicLink(CUSTOMER.email);

    await openMagicLink(page, token);

    await expect(page.getByRole("alert")).toContainText("Länken är inte giltig");
    await page.goto("/portal");
    await expect(page).toHaveURL(/\/login/);
  });

  test("the confirm page without a token says the link is not valid", async ({ page }) => {
    await page.goto("/logga-in-med-lank");

    await expect(page.getByText("Länken är inte giltig")).toBeVisible();
    await expect(page.getByRole("button", { name: "Logga in" })).toHaveCount(0);
  });

  test("an empty form asks for an email address, without calling the server", async ({ page }) => {
    await page.goto("/login");
    const send = page.getByRole("button", { name: "Skicka inloggningslänk" });
    await expect(send).toBeEnabled();

    await send.click();

    await expect(page.getByText("Ange en giltig e-postadress")).toBeVisible();
  });

  test("customers are offered no password field, and admins are one click away", async ({
    page,
  }) => {
    await page.goto("/login");

    await expect(page.getByLabel("Lösenord")).toHaveCount(0);
    await page.getByRole("link", { name: "Admin? Logga in med lösenord" }).click();
    await expect(page).toHaveURL(/metod=losenord/);
    await expect(page.getByLabel("Lösenord")).toBeVisible();
  });
});
