import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins/admin";
import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements } from "better-auth/plugins/admin/access";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { waitUntil } from "@vercel/functions";
import { eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import * as schema from "#/db/schema.ts";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordPolicyError,
} from "#/lib/auth-policy.ts";
import { sendEmail } from "#/server/email.ts";
import { passwordSetupEmail } from "#/server/email-templates.ts";

/**
 * What each role may do with the admin plugin's endpoints (create users, list users and so on).
 * Admins get all of it. A customer gets none: they only ever see their own timbank.
 */
const accessControl = createAccessControl(defaultStatements);
const adminRole = accessControl.newRole({ ...adminAc.statements });
const customerRole = accessControl.newRole({ user: [], session: [] });

/** How long an invite or password reset link works. */
const PASSWORD_LINK_VALID_HOURS = 24;

/** Admin endpoints that set a password, and the body field that holds it. */
const ADMIN_PASSWORD_FIELDS: Readonly<Record<string, string>> = {
  "/admin/create-user": "password",
  "/admin/set-user-password": "newPassword",
};

/**
 * Login. Only people we invite can sign in: there is no public sign-up.
 *
 * Roles (admin plugin): "admin" runs the business. "customer" is a contact at a customer company
 * and sees only that company's timbank. The company is `user.customerId`, which only server code
 * can set (`input: false`), never the person themselves.
 *
 * BETTER_AUTH_URL (the app's address) and BETTER_AUTH_SECRET come from the environment.
 */
export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),

  user: {
    additionalFields: {
      customerId: { type: "string", required: false, input: false },
    },
  },

  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    revokeSessionsOnPasswordReset: true,

    // One link for both cases. An invited person has not chosen a password yet (their email is
    // not marked verified), so they get the welcome wording. Long enough to survive a weekend.
    resetPasswordTokenExpiresIn: PASSWORD_LINK_VALID_HOURS * 60 * 60,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail(
        user.email,
        passwordSetupEmail({
          kind: user.emailVerified ? "reset" : "invite",
          name: user.name,
          link: url,
          validForHours: PASSWORD_LINK_VALID_HOURS,
        }),
      );
    },
    // Choosing a password proves the person owns the address, so an invite becomes an active account.
    onPasswordReset: async ({ user }) => {
      await db.update(schema.user).set({ emailVerified: true }).where(eq(schema.user.id, user.id));
    },
  },

  // Sending email must not delay the response (or reveal whether an account exists).
  advanced: { backgroundTasks: { handler: (promise) => waitUntil(promise) } },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    // No cookie cache: a role change or a revoked session must take effect on the next request.
  },

  // Serverless instances do not share memory, so counters live in the database.
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 10,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/request-password-reset": { window: 60, max: 3 },
      "/reset-password": { window: 60, max: 5 },
    },
  },

  hooks: {
    // The admin plugin sets passwords without applying `minPasswordLength`, so apply it here.
    before: createAuthMiddleware(async (ctx) => {
      const field = ADMIN_PASSWORD_FIELDS[ctx.path];
      if (!field) return;

      const body = (ctx.body ?? {}) as Record<string, unknown>;
      const problem = passwordPolicyError(body[field]);
      if (problem) throw new APIError("BAD_REQUEST", { message: problem });
    }),
  },

  plugins: [
    admin({
      ac: accessControl,
      // Only these two roles exist. The server refuses to give anyone another.
      roles: { admin: adminRole, customer: customerRole },
      defaultRole: "customer",
      adminRoles: ["admin"],
    }),
    tanstackStartCookies(), // keep last
  ],
});
