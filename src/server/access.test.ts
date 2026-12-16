import { describe, expect, it } from "vite-plus/test";

import {
  AccessError,
  canReceiveMagicLink,
  requireAccess,
  toAppSession,
  type AppSession,
} from "./access.ts";

const admin: AppSession = {
  id: "u1",
  name: "Anna",
  email: "anna@example.se",
  role: "admin",
  customerId: null,
};

const customer: AppSession = {
  id: "u2",
  name: "Bo",
  email: "bo@kund.se",
  role: "customer",
  customerId: "c1",
};

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return error instanceof AccessError ? error.code : `other error: ${String(error)}`;
  }
  return "no error";
}

describe("toAppSession", () => {
  it("keeps only what the app needs", () => {
    // Better Auth users carry more than we read: a picture, timestamps and so on.
    const fromAuth = {
      id: "u1",
      name: "Anna",
      email: "anna@example.se",
      role: "admin",
      banned: false,
      customerId: null,
      image: "x.png",
      emailVerified: true,
    };

    expect(toAppSession(fromAuth)).toEqual(admin);
  });

  it("gives no session when nobody is signed in", () => {
    expect(toAppSession(null)).toBeNull();
    expect(toAppSession(undefined)).toBeNull();
  });

  it("gives no session for a banned user, even with a valid role", () => {
    expect(
      toAppSession({ id: "u1", name: "A", email: "a@b.se", role: "admin", banned: true }),
    ).toBeNull();
  });

  it.each([null, undefined, "", "user", "Admin", "root", "admin,customer"])(
    "gives no session for the unknown role %j",
    (role) => {
      expect(toAppSession({ id: "u1", name: "A", email: "a@b.se", role })).toBeNull();
    },
  );

  it("treats a missing or empty customerId as none", () => {
    const base = { id: "u2", name: "Bo", email: "bo@kund.se", role: "customer" };

    expect(toAppSession({ ...base })?.customerId).toBeNull();
    expect(toAppSession({ ...base, customerId: "" })?.customerId).toBeNull();
    expect(toAppSession({ ...base, customerId: "c1" })?.customerId).toBe("c1");
  });
});

describe("requireAccess: admin", () => {
  it("lets an admin in", () => {
    expect(requireAccess(admin, "admin")).toBe(admin);
  });

  it("turns away someone who is not signed in", () => {
    expect(codeOf(() => requireAccess(null, "admin"))).toBe("UNAUTHORIZED");
  });

  it("turns away a customer", () => {
    expect(codeOf(() => requireAccess(customer, "admin"))).toBe("FORBIDDEN");
  });
});

describe("requireAccess: customer", () => {
  it("lets a customer contact in, with their company", () => {
    const allowed = requireAccess(customer, "customer");

    expect(allowed.customerId).toBe("c1");
  });

  it("turns away someone who is not signed in", () => {
    expect(codeOf(() => requireAccess(null, "customer"))).toBe("UNAUTHORIZED");
  });

  it("turns away an admin: customer data is reached through the admin pages", () => {
    expect(codeOf(() => requireAccess(admin, "customer"))).toBe("FORBIDDEN");
  });

  it("turns away a customer login that has no company", () => {
    expect(codeOf(() => requireAccess({ ...customer, customerId: null }, "customer"))).toBe(
      "FORBIDDEN",
    );
  });
});

describe("canReceiveMagicLink", () => {
  const customer = { role: "customer", banned: false, customerId: "c1" };

  it("lets an active customer contact with a company have a link", () => {
    expect(canReceiveMagicLink(customer)).toBe(true);
    expect(canReceiveMagicLink({ ...customer, banned: null })).toBe(true);
  });

  it("gives nothing to an address we don't know", () => {
    expect(canReceiveMagicLink(undefined)).toBe(false);
  });

  it("gives nothing to an admin, who uses a password", () => {
    expect(canReceiveMagicLink({ ...customer, role: "admin" })).toBe(false);
  });

  it("gives nothing to a banned customer", () => {
    expect(canReceiveMagicLink({ ...customer, banned: true })).toBe(false);
  });

  it.each([null, "", undefined])("gives nothing to a customer without a company (%j)", (id) => {
    expect(canReceiveMagicLink({ ...customer, customerId: id })).toBe(false);
  });

  it.each([null, undefined, "", "owner"])("gives nothing to the unknown role %j", (role) => {
    expect(canReceiveMagicLink({ ...customer, role })).toBe(false);
  });
});
