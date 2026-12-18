import { expect, test, type APIRequestContext } from "@playwright/test";

import { watchBrowserErrors } from "./browser-errors.ts";
import { CUSTOMER } from "./test-accounts.ts";

const ORIGIN = "http://localhost:3000";

interface SessionBody {
  user: { id: string; email: string; role: string; customerId: string | null };
}

async function currentSession(request: APIRequestContext): Promise<SessionBody> {
  const response = await request.get("/api/auth/get-session");
  expect(response.ok()).toBe(true);
  return (await response.json()) as SessionBody;
}

test.describe("signed in as a customer contact", () => {
  test.use({ storageState: CUSTOMER.storageState });

  test("sees their own area, with their name, and nothing logs an error", async ({ page }) => {
    const errors = watchBrowserErrors(page);

    await page.goto("/portal");

    await expect(page.getByRole("heading", { name: "Din timbank" })).toBeVisible();
    await expect(page.getByText("Testkund", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("can't open the admin area: they land in their own", async ({ page }) => {
    await page.goto("/admin");

    await expect(page).toHaveURL(/\/portal$/);
    await expect(page.getByRole("heading", { name: "Din timbank" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Kunder" })).toHaveCount(0);
  });

  test("can't reach the admin area by a deeper address either", async ({ page }) => {
    await page.goto("/admin/kunder/ny");

    await expect(page).not.toHaveURL(/\/admin/);
  });

  test("skips the login form when already signed in", async ({ page }) => {
    await page.goto("/login");

    await expect(page).toHaveURL(/\/portal$/);
  });

  test("is not sent into the admin area by a login link", async ({ page }) => {
    await page.goto("/login?redirect=%2Fadmin%2Fkunder");

    await expect(page).toHaveURL(/\/portal$/);
  });

  test("can't open any admin page, including customers and timbanks", async ({ page }) => {
    for (const path of [
      "/admin/kunder/ny",
      "/admin/kunder/some-customer",
      "/admin/kunder/some-customer/timbanker/ny",
      "/admin/kunder/some-customer/timbanker/some-bank",
      "/admin/kunder/some-customer/tid/ny",
      "/admin/kunder/some-customer/tid/some-entry",
      "/admin/kunder/some-customer/kontakter/ny",
      "/admin/kunder/some-customer/fakturor/ny",
      "/admin/kunder/some-customer/manadstimbank",
      "/admin/administratorer",
      "/admin/kunder/some-customer/fakturor/some-invoice",
    ]) {
      await page.goto(path);

      await expect(page, path).toHaveURL(/\/portal$/);
      await expect(page.getByRole("heading", { name: "Din timbank" })).toBeVisible();
    }
  });

  test("is turned away by the admin API", async ({ request }) => {
    const me = await currentSession(request);
    const headers = { origin: ORIGIN };

    const list = await request.get("/api/auth/admin/list-users", { headers });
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
      data: { userId: me.user.id, role: "admin" },
    });

    expect(list.status()).toBe(403);
    expect(create.status()).toBe(403);
    expect(promote.status()).toBe(403);
    expect((await currentSession(request)).user.role).toBe("customer");
  });

  test("can't change their own role or company, only their name", async ({ request }) => {
    const before = await currentSession(request);

    await request.post("/api/auth/update-user", {
      headers: { origin: ORIGIN },
      data: { name: "Testkund", role: "admin", customerId: "some-other-company" },
    });

    const after = await currentSession(request);
    expect(after.user.role).toBe("customer");
    expect(after.user.customerId).toBe(before.user.customerId);
  });

  test("has no password, and can't get one by asking for a reset", async ({ request }) => {
    const headers = { origin: ORIGIN };
    const attempt = { email: CUSTOMER.email, password: "a-long-enough-password" };

    // A reset link would let them choose a password. None is sent to a customer, but the answer
    // is the same as for anyone else.
    const reset = await request.post("/api/auth/request-password-reset", {
      headers,
      data: { email: CUSTOMER.email, redirectTo: `${ORIGIN}/aterstall-losenord` },
    });
    const signIn = await request.post("/api/auth/sign-in/email", { headers, data: attempt });

    expect(reset.ok()).toBe(true);
    expect(signIn.status()).toBe(401);
  });

  test("a request from another site is refused, even with their cookies", async ({ request }) => {
    const response = await request.post("/api/auth/update-user", {
      headers: { origin: "https://evil.example" },
      data: { name: "Hacked" },
    });

    expect(response.status()).toBe(403);
    expect((await currentSession(request)).user.email).toBe(CUSTOMER.email);
  });
});
