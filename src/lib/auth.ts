import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins/admin";
import { magicLink } from "better-auth/plugins/magic-link";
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
import {
  CUSTOMER_SESSION_HOURS,
  MAGIC_LINK_VALID_MINUTES,
  sessionExpiresAt,
} from "#/lib/session-policy.ts";
import { canReceiveMagicLink } from "#/server/access.ts";
import { magicLinkEmail, passwordSetupEmail } from "#/server/email-templates.ts";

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
      // Passwords are for admins. A customer who asks for one gets nothing, so they can never
      // end up with a password. The page says the same thing either way.
      const [owner] = await db
        .select({ role: schema.user.role })
        .from(schema.user)
        .where(eq(schema.user.id, user.id));
      if (owner?.role !== "admin") return;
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
    // The longest a session can last (an admin's). Customers get less, see the hook below.
    expiresIn: 60 * 60 * 24 * 7,
    // Never extend a session. With refresh on, Better Auth would stretch a customer's 6 hours to
    // the 7 days above the first time the session is used. So both end when the hook says.
    disableSessionRefresh: true,
    // No cookie cache: a role change or a revoked session must take effect on the next request.
  },

  databaseHooks: {
    session: {
      create: {
        // A customer is signed in for 6 hours, an admin for 7 days. Better Auth has one setting
        // for everyone, so the end time is decided here, when the session is created.
        before: async (session) => {
          const [owner] = await db
            .select({ role: schema.user.role })
            .from(schema.user)
            .where(eq(schema.user.id, session.userId));
          return { data: { ...session, expiresAt: sessionExpiresAt(owner?.role, new Date()) } };
        },
      },
    },
  },

  // Serverless instances do not share memory, so counters live in the database.
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 10,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-in/magic-link": { window: 60, max: 5 },
      "/magic-link/verify": { window: 60, max: 10 },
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
    magicLink({
      expiresIn: MAGIC_LINK_VALID_MINUTES * 60,
      // A link only signs in someone who already exists. It never creates an account.
      disableSignUp: true,
      sendMagicLink: async ({ email, token }, ctx) => {
        const send = async () => {
          // Only customer contacts get a link: admins use a password. Anyone else, and any
          // address we don't know, gets nothing, and is told the same as everybody.
          const [person] = await db
            .select({
              name: schema.user.name,
              role: schema.user.role,
              banned: schema.user.banned,
              customerId: schema.user.customerId,
            })
            .from(schema.user)
            .where(eq(schema.user.email, email.trim().toLowerCase()));
          if (!person || !canReceiveMagicLink(person)) return;

          // The link goes to our own page, where a click uses the token up. A link that was used
          // up by a mail scanner opening it ahead of the person would be worthless.
          const origin = new URL(ctx?.context.baseURL ?? "").origin;
          const link = `${origin}/logga-in-med-lank?token=${encodeURIComponent(token)}`;
          await sendEmail(
            email,
            magicLinkEmail({
              name: person.name,
              link,
              validForMinutes: MAGIC_LINK_VALID_MINUTES,
              sessionHours: CUSTOMER_SESSION_HOURS,
            }),
          );
        };
        // In the background, so the response is just as fast for an address we don't know.
        if (ctx) ctx.context.runInBackgroundOrAwait(send());
        else await send();
      },
    }),
    tanstackStartCookies(), // keep last
  ],
});
