import { z } from "zod";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "#/lib/auth-policy.ts";

/**
 * The login form only checks that something was typed. The password rules apply when a password
 * is chosen, and the login must not reveal what they are.
 */
export const loginSchema = z.object({
  email: z.email("Ange en giltig e-postadress"),
  password: z.string().min(1, "Ange ditt lösenord"),
});

/** A customer asking for a login link: just their email address. */
export const magicLinkSchema = z.object({
  email: z.email("Ange en giltig e-postadress"),
});

export const forgotPasswordSchema = z.object({
  email: z.email("Ange en giltig e-postadress"),
});

export const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(PASSWORD_MIN_LENGTH, `Lösenordet måste vara minst ${PASSWORD_MIN_LENGTH} tecken`)
      .max(PASSWORD_MAX_LENGTH, `Lösenordet får vara högst ${PASSWORD_MAX_LENGTH} tecken`),
    confirmPassword: z.string(),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Lösenorden matchar inte",
    path: ["confirmPassword"],
  });

export type LoginValues = z.infer<typeof loginSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
