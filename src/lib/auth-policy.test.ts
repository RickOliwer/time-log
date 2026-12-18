import { describe, expect, it } from "vite-plus/test";

import {
  adminPasswordProblem,
  isServerOnlyAuthPath,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordPolicyError,
} from "./auth-policy.ts";

describe("passwordPolicyError", () => {
  it("accepts a password of exactly the minimum length", () => {
    expect(passwordPolicyError("a".repeat(PASSWORD_MIN_LENGTH))).toBeNull();
  });

  it("accepts a password of exactly the maximum length", () => {
    expect(passwordPolicyError("a".repeat(PASSWORD_MAX_LENGTH))).toBeNull();
  });

  it("rejects one character too few, in Swedish", () => {
    expect(passwordPolicyError("a".repeat(PASSWORD_MIN_LENGTH - 1))).toBe(
      "Lösenordet måste vara minst 12 tecken",
    );
  });

  it("rejects one character too many", () => {
    expect(passwordPolicyError("a".repeat(PASSWORD_MAX_LENGTH + 1))).toBe(
      "Lösenordet får vara högst 128 tecken",
    );
  });

  it.each([undefined, null, 123456789012, {}, ["a".repeat(20)]])(
    "rejects a value that is not a string: %j",
    (value) => {
      expect(passwordPolicyError(value)).toBe("Ange ett lösenord");
    },
  );
});

describe("adminPasswordProblem", () => {
  const strong = "a".repeat(PASSWORD_MIN_LENGTH);

  it("lets a customer contact be created without a password: they sign in with a link", () => {
    expect(
      adminPasswordProblem("/admin/create-user", { role: "customer", email: "a@b.test" }),
    ).toBeNull();
  });

  it("still insists on a password for an admin", () => {
    expect(adminPasswordProblem("/admin/create-user", { role: "admin" })).toBe("Ange ett lösenord");
  });

  it("insists on a password when no role is given, since the role would be decided elsewhere", () => {
    expect(adminPasswordProblem("/admin/create-user", {})).toBe("Ange ett lösenord");
    expect(adminPasswordProblem("/admin/create-user", undefined)).toBe("Ange ett lösenord");
  });

  it("checks a password that is given, whoever it is for", () => {
    expect(
      adminPasswordProblem("/admin/create-user", { role: "admin", password: strong }),
    ).toBeNull();
    expect(adminPasswordProblem("/admin/create-user", { role: "admin", password: "short" })).toBe(
      "Lösenordet måste vara minst 12 tecken",
    );
    expect(
      adminPasswordProblem("/admin/create-user", { role: "customer", password: "short" }),
    ).toBe("Lösenordet måste vara minst 12 tecken");
  });

  it("always requires a new password when one is set for an existing user", () => {
    expect(adminPasswordProblem("/admin/set-user-password", { role: "customer" })).toBe(
      "Ange ett lösenord",
    );
    expect(adminPasswordProblem("/admin/set-user-password", { newPassword: strong })).toBeNull();
    expect(adminPasswordProblem("/admin/set-user-password", { newPassword: "short" })).toBe(
      "Lösenordet måste vara minst 12 tecken",
    );
  });

  it("has nothing to say about other endpoints", () => {
    expect(adminPasswordProblem("/sign-in/email", { password: "x" })).toBeNull();
    expect(adminPasswordProblem("/admin/list-users", {})).toBeNull();
  });
});

describe("isServerOnlyAuthPath", () => {
  it.each([
    // The admin plugin: list, create, ban or impersonate any user, in any org.
    "/admin/list-users",
    "/admin/create-user",
    "/admin/set-role",
    "/admin/impersonate-user",
    // The organization plugin: who is in an org, and what they may do, is decided by our own
    // server functions and their rules (only the owner invites, the last owner stays).
    "/organization/create",
    "/organization/invite-member",
    "/organization/accept-invitation",
    "/organization/update-member-role",
    "/organization/remove-member",
    "/organization/delete",
    "/organization/list-members",
    "/organization/set-active",
  ])("keeps %s away from the browser", (path) => {
    expect(isServerOnlyAuthPath(path)).toBe(true);
  });

  it.each([
    "/sign-in/email",
    "/sign-in/magic-link",
    "/magic-link/verify",
    "/sign-out",
    "/get-session",
    "/request-password-reset",
    "/reset-password",
    // Only whole path segments count: a path that merely starts with the same letters is not one.
    "/administrator",
    "/organizations-help",
  ])("lets the browser call %s", (path) => {
    expect(isServerOnlyAuthPath(path)).toBe(false);
  });
});
