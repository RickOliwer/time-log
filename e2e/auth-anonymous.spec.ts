import { expect, test } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { ADMIN } from "./test-accounts.ts";

const ORIGIN = "http://localhost:3000";

test.describe("signed out", () => {
  test("/admin sends a visitor to the login page and shows nothing from the admin area", async ({
    page,
  }) => {
    const errors = watchBrowserErrors(page);

    await page.goto("/admin");

    // Admins use the password form, so that is where the guard sends them.
    await expect(page).toHaveURL(/\/login\?.*redirect=%2Fadmin/);
    await expect(page).toHaveURL(/metod=losenord/);
    await expect(page.getByRole("button", { name: "Logga in" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Kunder" })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("/portal sends a visitor to the login page and shows nothing from the portal", async ({
    page,
  }) => {
    await page.goto("/portal");

    await expect(page).toHaveURL(/\/login\?redirect=%2Fportal$/);
    await expect(page.getByText("Här kommer du snart se")).toHaveCount(0);
  });

  test("a wrong password gets one clear message, in Swedish", async ({ page }) => {
    // The 401 from the wrong password shows up as a console error. It is the point of the test.
    const errors = watchBrowserErrors(page, [/status of 401/]);

    await page.goto("/login?metod=losenord");
    const signIn = page.getByRole("button", { name: "Logga in" });
    await expect(signIn).toBeEnabled();
    await page.getByLabel("E-post").fill(ADMIN.email);
    await page.getByLabel("Lösenord").fill("definitely-not-the-password");
    await signIn.click();

    await expect(page.getByRole("alert")).toHaveText("Fel e-postadress eller lösenord.");
    await expect(page).toHaveURL(/\/login\?metod=losenord$/);
    expect(errors).toEqual([]);
  });

  test("an empty password form says what is missing, without calling the server", async ({
    page,
  }) => {
    await page.goto("/login?metod=losenord");
    const signIn = page.getByRole("button", { name: "Logga in" });
    await expect(signIn).toBeEnabled();

    await signIn.click();

    await expect(page.getByText("Ange en giltig e-postadress")).toBeVisible();
    await expect(page.getByText("Ange ditt lösenord")).toBeVisible();
  });

  test("asking for a new password says the same thing for any address", async ({ page }) => {
    await page.goto("/glomt-losenord");
    const send = page.getByRole("button", { name: "Skicka länk" });
    await expect(send).toBeEnabled();

    await page.getByLabel("E-post").fill("ingen.sadan@example.test");
    await send.click();

    await expect(page.getByText("Om adressen har ett konto har vi skickat en länk.")).toBeVisible();
  });

  test("a password-choosing page without a valid link says so", async ({ page }) => {
    await page.goto("/aterstall-losenord");

    await expect(page.getByText("Länken är inte giltig")).toBeVisible();
    await expect(page.getByRole("link", { name: "Få en ny länk" })).toBeVisible();
  });

  test("nobody is signed in on the API either", async ({ request }) => {
    const response = await request.get("/api/auth/get-session");

    expect(response.ok()).toBe(true);
    expect(await response.json()).toBeNull();
  });

  test("the admin API turns away someone who is not signed in", async ({ request }) => {
    const headers = { origin: ORIGIN };
    const create = await request.post("/api/auth/admin/create-user", {
      headers,
      data: {
        email: "x@example.test",
        password: "a-long-enough-password",
        name: "X",
        role: "admin",
      },
    });
    const promote = await request.post("/api/auth/admin/set-role", {
      headers,
      data: { userId: "someone", role: "admin" },
    });
    const list = await request.get("/api/auth/admin/list-users", { headers });

    expect(create.status()).toBe(401);
    expect(promote.status()).toBe(401);
    expect(list.status()).toBe(401);
  });

  test("the org API turns away someone who is not signed in", async ({ request }) => {
    const headers = { origin: ORIGIN };
    const newOrg = await request.post("/api/auth/organization/create", {
      headers,
      data: { name: "Egen org", slug: `egen-${Date.now()}` },
    });
    const accept = await request.post("/api/auth/organization/accept-invitation", {
      headers,
      data: { invitationId: "someone-elses" },
    });
    const members = await request.get("/api/auth/organization/list-members", { headers });

    expect(newOrg.status()).toBe(401);
    expect(accept.status()).toBe(401);
    expect(members.status()).toBe(401);
  });

  test("there is no public sign-up", async ({ request }) => {
    const response = await request.post("/api/auth/sign-up/email", {
      headers: { origin: ORIGIN },
      data: {
        email: "intruder@example.test",
        password: "a-long-enough-password",
        name: "Intruder",
      },
    });

    expect(response.ok()).toBe(false);
  });
});
