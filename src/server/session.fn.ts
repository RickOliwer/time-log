import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import type { AppSession } from "./access.ts";
import { sessionFromHeaders } from "./session.ts";

/**
 * Who is signed in, for the route guards and the login page. It only ever returns the caller's
 * own details, or null.
 */
export const getSessionContext = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ readonly session: AppSession | null }> => {
    return { session: await sessionFromHeaders(getRequest().headers) };
  },
);
