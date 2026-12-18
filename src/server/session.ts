import { notFound } from "@tanstack/react-router";
import { getRequest } from "@tanstack/react-start/server";

import { db } from "#/db/index.ts";
import { auth } from "#/lib/auth.ts";
import {
  adminInOrg,
  requireAccess,
  requireOrgOwner,
  requirePlatformOwner,
  toAppSession,
  type AdminSession,
  type AppSession,
  type CustomerSession,
} from "./access.ts";
import { customerInOrg } from "./org-queries.ts";
import { membershipOf } from "./orgs.ts";

/** Reads the signed-in person from a request's cookies. Null when nobody (valid) is signed in. */
export async function sessionFromHeaders(headers: Headers): Promise<AppSession | null> {
  const session = await auth.api.getSession({ headers });
  return toAppSession(session?.user);
}

/**
 * The signed-in admin with their org, for a request's headers. The membership is read on every
 * request (not kept on the session), so an admin removed from their org loses access at once.
 */
export async function adminFromHeaders(headers: Headers): Promise<AdminSession> {
  const session = requireAccess(await sessionFromHeaders(headers), "admin");
  return adminInOrg(session, await membershipOf(session.id));
}

/**
 * Use at the top of every admin-only server function. A route guard is not enough: server
 * functions can be called directly, so each one checks for itself. The admin comes with their
 * org: scope everything by `organizationId`.
 */
export async function requireAdmin(): Promise<AdminSession> {
  return adminFromHeaders(getRequest().headers);
}

/**
 * Use at the top of every admin server function about one customer, instead of `requireAdmin()`.
 * A customer of another org, one in no org, and one that does not exist are all "not found": an
 * admin can't tell them apart, so another org's customers can't be guessed at.
 */
export async function requireAdminOf(customerId: string): Promise<AdminSession> {
  const admin = await requireAdmin();
  if (!(await customerInOrg(db, customerId, admin.organizationId))) throw notFound();
  return admin;
}

/** Use at the top of every server function only an org's owner may call. */
export async function requireOwner(): Promise<AdminSession> {
  return requireOrgOwner(await requireAdmin());
}

/** Use at the top of every server function only the platform owner may call. */
export async function requirePlatformOwnerSession(): Promise<AppSession> {
  return requirePlatformOwner(await sessionFromHeaders(getRequest().headers));
}

/**
 * Use at the top of every server function a customer may call. The company comes from the
 * session, never from the request, so a customer can't ask for another company's data.
 */
export async function requireCustomer(): Promise<CustomerSession> {
  return requireAccess(await sessionFromHeaders(getRequest().headers), "customer");
}
