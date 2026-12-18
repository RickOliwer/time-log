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

  test("is turned away by the admin and org APIs: those are for the server's own code", async ({
    request,
  }) => {
    const headers = { origin: ORIGIN };
    const session = await request.get("/api/auth/get-session", { headers });
    const me = (await session.json()) as { user: { id: string; role: string } };

    // The admin plugin reaches every user of every org. Until orgs, an admin could use it; now
    // only our server code does (adding a contact, see contacts.spec.ts), never a browser.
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
    // The organization plugin has its own rules, not ours: only our server functions decide.
    const newOrg = await request.post("/api/auth/organization/create", {
      headers,
      data: { name: "Egen org", slug: `egen-${Date.now()}` },
    });
    const invite = await request.post("/api/auth/organization/invite-member", {
      headers,
      data: { email: "y@example.test", role: "owner" },
    });
    const members = await request.get("/api/auth/organization/list-members", { headers });

    for (const response of [list, create, newOrg, invite, members]) {
      expect(response.status()).toBe(403);
    }
    // Still signed in, with nothing changed.
    const after = await request.get("/api/auth/get-session", { headers });
    expect(((await after.json()) as { user: { id: string; role: string } }).user).toMatchObject({
      id: me.user.id,
      role: "admin",
    });
  });
});
