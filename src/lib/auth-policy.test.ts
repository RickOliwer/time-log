import { describe, expect, it } from "vite-plus/test";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, passwordPolicyError } from "./auth-policy.ts";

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
