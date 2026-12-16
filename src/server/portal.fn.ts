/**
 * The customer's server function. It takes no input at all: the company comes from the session
 * (`requireCustomer`), so there is nothing a customer could change to ask for another company.
 */
import { createServerFn } from "@tanstack/react-start";

import { getPortalView } from "./portal.ts";
import { requireCustomer } from "./session.ts";

export const getPortal = createServerFn({ method: "GET" }).handler(async () => {
  const session = await requireCustomer();
  return { portal: await getPortalView(session.customerId) };
});
