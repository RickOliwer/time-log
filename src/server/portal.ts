import { getCustomerDetail } from "./customers.ts";
import { toPortalView, type PortalView } from "./portal-view.ts";

/** The portal's data for one company, or null if it no longer exists. */
export async function getPortalView(customerId: string): Promise<PortalView | null> {
  const detail = await getCustomerDetail(customerId);
  return detail ? toPortalView(detail) : null;
}
