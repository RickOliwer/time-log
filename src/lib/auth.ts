import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins/admin";
import { magicLink } from "better-auth/plugins/magic-link";
import { organization } from "better-auth/plugins/organization";
import {
  defaultStatements as orgStatements,
  ownerAc as orgOwnerAc,
} from "better-auth/plugins/organization/access";
import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements } from "better-auth/plugins/admin/access";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { waitUntil } from "@vercel/functions";
import { eq } from "drizzle-orm";

import { db } from "#/db/index.ts";
import * as schema from "#/db/schema.ts";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  adminPasswordProblem,
  isServerOnlyAuthPath,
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
 * What each role may do with the admin plugin's endpoints (create users, list users and so on):
 * nothing, for anyone. Those endpoints reach every user of every org, and an admin only runs their
 * own org. Our server code calls them without a session (see `accounts.ts`), which the plugin
 * allows, and the browser can't reach them at all (`isServerOnlyAuthPath`).
 */
const accessControl = createAccessControl(defaultStatements);
const adminRole = accessControl.newRole({ user: [], session: [] });
const customerRole = accessControl.newRole({ user: [], session: [] });

/**
 * Roles inside an org (the organization plugin). The owner manages the org and its people; an
 * admin does the timbank work and may change nothing about the org. Our server functions decide
 * the rest; these are the plugin's own checks, for calls made with a person's session.
 */
const orgAccessControl = createAccessControl(orgStatements);
const orgOwnerRole = orgAccessControl.newRole({ ...orgOwnerAc.statements });
const orgAdminRole = orgAccessControl.newRole({
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: [],
});

/** How long an invitation to join an org works. */
const INVITATION_VALID_DAYS = 7;

/** How long an invite or password reset link works. */
const PASSWORD_LINK_VALID_HOURS = 24;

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
      /** Runs the platform: may create orgs. Only set by `scripts/create-admin.ts`. */
      platformOwner: { type: "boolean", required: false, defaultValue: false, input: false },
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
      // A request from a browser has a `request`; our own `auth.api` calls do not. Refuse the
      // plugin endpoints that only our server code may use, whoever is signed in: 401 to nobody,
      // 403 to anybody, as the plugins themselves answer.
      if (ctx.request && isServerOnlyAuthPath(ctx.path)) {
        const signedIn = await getSessionFromCtx(ctx).catch(() => null);
        throw new APIError(signedIn ? "FORBIDDEN" : "UNAUTHORIZED");
      }
      const problem = adminPasswordProblem(ctx.path, ctx.body);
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
    organization({
      ac: orgAccessControl,
      roles: { owner: orgOwnerRole, admin: orgAdminRole },
      creatorRole: "owner",
      // Only the platform owner makes orgs, through our own server function (no session).
      allowUserToCreateOrganization: false,
      invitationExpiresIn: INVITATION_VALID_DAYS * 24 * 60 * 60,
      cancelPendingInvitationsOnReInvite: true,
      // An org is never deleted by its people: its customers' history must stay.
      disableOrganizationDeletion: true,
      teams: { enabled: false },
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
