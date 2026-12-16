import { describe, expect, it } from "vite-plus/test";

import { forgotPasswordSchema, loginSchema, resetPasswordSchema } from "./auth.ts";

const validPassword = "a-long-enough-password";

function messagesOf(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe("loginSchema", () => {
  it("accepts an email and any password", () => {
    expect(loginSchema.safeParse({ email: "bo@kund.se", password: "x" }).success).toBe(true);
  });

  it("rejects a bad email and an empty password, in Swedish", () => {
    const result = loginSchema.safeParse({ email: "not-an-email", password: "" });

    expect(messagesOf(result)).toEqual(["Ange en giltig e-postadress", "Ange ditt lösenord"]);
  });
});

describe("forgotPasswordSchema", () => {
  it("accepts an email", () => {
    expect(forgotPasswordSchema.safeParse({ email: "bo@kund.se" }).success).toBe(true);
  });

  it.each(["", "bo", "bo@", "@kund.se"])("rejects %j", (email) => {
    expect(forgotPasswordSchema.safeParse({ email }).success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("accepts matching passwords of a good length", () => {
    expect(
      resetPasswordSchema.safeParse({ newPassword: validPassword, confirmPassword: validPassword })
        .success,
    ).toBe(true);
  });

  it("rejects a password that is too short", () => {
    const result = resetPasswordSchema.safeParse({
      newPassword: "short",
      confirmPassword: "short",
    });

    expect(messagesOf(result)).toEqual(["Lösenordet måste vara minst 12 tecken"]);
  });

  it("rejects passwords that do not match, on the repeat field", () => {
    const result = resetPasswordSchema.safeParse({
      newPassword: validPassword,
      confirmPassword: `${validPassword}x`,
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      message: "Lösenorden matchar inte",
      path: ["confirmPassword"],
    });
  });
});
