import { describe, expect, it } from "vite-plus/test";

import { safeRedirectPath } from "./safe-redirect.ts";

describe("safeRedirectPath", () => {
  it("lets an admin go back to a page inside /admin", () => {
    expect(safeRedirectPath("/admin", "admin")).toBe("/admin");
    expect(safeRedirectPath("/admin/kunder/ny", "admin")).toBe("/admin/kunder/ny");
    expect(safeRedirectPath("/admin?tab=1", "admin")).toBe("/admin?tab=1");
  });

  it("lets a customer go back to a page inside /portal", () => {
    expect(safeRedirectPath("/portal", "customer")).toBe("/portal");
    expect(safeRedirectPath("/portal/historik", "customer")).toBe("/portal/historik");
  });

  it("sends each role home when there is nothing to go back to", () => {
    expect(safeRedirectPath(undefined, "admin")).toBe("/admin");
    expect(safeRedirectPath(undefined, "customer")).toBe("/portal");
    expect(safeRedirectPath(42, "admin")).toBe("/admin");
  });

  it("never sends a customer into /admin, or an admin into /portal", () => {
    expect(safeRedirectPath("/admin", "customer")).toBe("/portal");
    expect(safeRedirectPath("/admin/kunder", "customer")).toBe("/portal");
    expect(safeRedirectPath("/portal", "admin")).toBe("/admin");
  });

  it.each([
    "https://evil.example/admin",
    "//evil.example",
    "/admin//evil.example",
    "/admin/../secret",
    "/administrator",
    "/adminx",
    "admin",
    "\\admin",
    "/admin\\evil",
    "/admin\nSet-Cookie: x=1",
    "javascript:alert(1)",
    "",
  ])("sends an admin home instead of %j", (input) => {
    expect(safeRedirectPath(input, "admin")).toBe("/admin");
  });
});
