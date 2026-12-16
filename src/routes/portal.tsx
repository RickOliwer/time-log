import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { AppShell } from "#/components/app-shell.tsx";
import { homePathFor } from "#/lib/roles.ts";
import { getSessionContext } from "#/server/session.fn.ts";

export const Route = createFileRoute("/portal")({
  // Everything under /portal is for customer contacts. This only decides which page to show: the
  // server functions behind the pages check for themselves (requireCustomer).
  beforeLoad: async ({ location }) => {
    const { session } = await getSessionContext();
    if (!session) throw redirect({ to: "/login", search: { redirect: location.pathname } });
    if (session.role !== "customer") throw redirect({ href: homePathFor(session.role) });
    return { session };
  },
  head: () => ({
    meta: [{ title: "Din timbank · Timbank" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: PortalLayout,
});

function PortalLayout() {
  const { session } = Route.useRouteContext();

  return (
    <AppShell area="Din timbank" name={session.name} role={session.role}>
      <Outlet />
    </AppShell>
  );
}
