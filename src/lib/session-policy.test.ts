import { describe, expect, it } from "vite-plus/test";

import { sessionExpiresAt } from "./session-policy.ts";

const now = new Date("2026-12-16T10:00:00.000Z");

describe("sessionExpiresAt", () => {
  it("ends a customer's session after 6 hours", () => {
    expect(sessionExpiresAt("customer", now).toISOString()).toBe("2026-12-16T16:00:00.000Z");
  });

  it("ends an admin's session after 7 days", () => {
    expect(sessionExpiresAt("admin", now).toISOString()).toBe("2026-12-23T10:00:00.000Z");
  });

  it.each([null, undefined, "", "owner", "ADMIN", 1])(
    "gives the shortest time to the unknown role %j",
    (role) => {
      expect(sessionExpiresAt(role, now).toISOString()).toBe("2026-12-16T16:00:00.000Z");
    },
  );

  it("does not change the date it is given", () => {
    sessionExpiresAt("admin", now);

    expect(now.toISOString()).toBe("2026-12-16T10:00:00.000Z");
  });
});
