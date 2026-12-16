import { getRequest } from "@tanstack/react-start/server";

import { auth } from "#/lib/auth.ts";
import { requireAccess, toAppSession, type AppSession, type CustomerSession } from "./access.ts";

/** Reads the signed-in person from a request's cookies. Null when nobody (valid) is signed in. */
export async function sessionFromHeaders(headers: Headers): Promise<AppSession | null> {
  const session = await auth.api.getSession({ headers });
  return toAppSession(session?.user);
}

/**
 * Use at the top of every admin-only server function. A route guard is not enough: server
 * functions can be called directly, so each one checks for itself.
 */
export async function requireAdmin(): Promise<AppSession> {
  return requireAccess(await sessionFromHeaders(getRequest().headers), "admin");
}

/**
 * Use at the top of every server function a customer may call. The company comes from the
 * session, never from the request, so a customer can't ask for another company's data.
 */
export async function requireCustomer(): Promise<CustomerSession> {
  return requireAccess(await sessionFromHeaders(getRequest().headers), "customer");
}
