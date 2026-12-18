/**
 * Server functions for the people of an org. Seeing who is in the org is for every admin
 * (`requireAdmin()`); inviting, removing and changing roles is for its owner (`requireOwner()`).
 * Each one works in the caller's own org only.
 *
 * The two invitation functions are for someone without an account: the invitation's id, from the
 * emailed link, is what lets them in, and it works once.
 */
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { waitUntil } from "@vercel/functions";

import { auth } from "#/lib/auth.ts";
import {
  acceptInvitationSchema,
  changeMemberRoleSchema,
  invitationIdSchema,
  inviteAdminSchema,
  memberIdSchema,
} from "#/lib/schemas/org.ts";
import {
  acceptInvitation,
  cancelInvitation,
  changeMemberRole,
  invitationView,
  inviteAdmin,
  listOrgPeople,
  removeMember,
  resendInvitation,
} from "./org-admins.ts";
import { requireAdmin, requireOwner } from "./session.ts";

function origin(): string {
  return new URL(getRequest().url).origin;
}

export const listOrgPeopleFn = createServerFn({ method: "GET" }).handler(async () => {
  const admin = await requireAdmin();
  const people = await listOrgPeople(admin.organizationId);
  return {
    ...people,
    canManage: admin.orgRole === "owner",
    myEmail: admin.email,
    // The server's clock, so the page shows the same expired invitations on the server and in
    // the browser.
    now: new Date().toISOString(),
  };
});

export const inviteAdminFn = createServerFn({ method: "POST" })
  .validator(inviteAdminSchema)
  .handler(async ({ data }) => {
    const owner = await requireOwner();
    return inviteAdmin(owner, data, origin(), waitUntil);
  });

export const resendInvitationFn = createServerFn({ method: "POST" })
  .validator(invitationIdSchema)
  .handler(async ({ data }) => {
    const owner = await requireOwner();
    return resendInvitation(owner, data.invitationId, origin(), waitUntil);
  });

export const cancelInvitationFn = createServerFn({ method: "POST" })
  .validator(invitationIdSchema)
  .handler(async ({ data }) => {
    const owner = await requireOwner();
    return cancelInvitation(owner, data.invitationId);
  });

export const changeMemberRoleFn = createServerFn({ method: "POST" })
  .validator(changeMemberRoleSchema)
  .handler(async ({ data }) => {
    const owner = await requireOwner();
    return changeMemberRole(owner, data.memberId, data.role);
  });

export const removeMemberFn = createServerFn({ method: "POST" })
  .validator(memberIdSchema)
  .handler(async ({ data }) => {
    const owner = await requireOwner();
    return removeMember(owner, data.memberId);
  });

/** For the invitation page: the org and the address, or why the link can't be used. */
export const getInvitationFn = createServerFn({ method: "GET" })
  .validator(invitationIdSchema)
  .handler(async ({ data }) => invitationView(data.invitationId));

/**
 * Accepts an invitation and signs the new admin in. Signing in here, on the server, sets the
 * session cookie on this response (Better Auth's TanStack Start plugin).
 */
export const acceptInvitationFn = createServerFn({ method: "POST" })
  .validator(acceptInvitationSchema)
  .handler(async ({ data }) => {
    const accepted = await acceptInvitation(data.invitationId, {
      name: data.name,
      password: data.password,
    });
    if (!accepted.ok) return accepted;
    await auth.api.signInEmail({
      body: { email: accepted.email, password: data.password },
      headers: getRequest().headers,
    });
    return { ok: true as const };
  });
