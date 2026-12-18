import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";

import { AppShell } from "#/components/app-shell.tsx";
import { homePathFor } from "#/lib/roles.ts";
import { getSessionContext } from "#/server/session.fn.ts";

export const Route = createFileRoute("/admin")({
  // Everything under /admin is for admins. This only decides which page to show: the server
  // functions behind the pages check for themselves (requireAdmin).
  beforeLoad: async ({ location }) => {
    const { session } = await getSessionContext();
    if (!session)
      throw redirect({ to: "/login", search: { redirect: location.pathname, metod: "losenord" } });
    if (session.role !== "admin") throw redirect({ href: homePathFor(session.role) });
    return { session };
  },
  head: () => ({
    meta: [{ title: "Admin · Timbank" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminLayout,
});

function AdminLayout() {
  const { session } = Route.useRouteContext();

  return (
    <AppShell
      area="Admin"
      name={session.name}
      role={session.role}
      nav={[
        { to: "/admin", label: "Kunder" },
        { to: "/admin/administratorer", label: "Administratörer" },
      ]}
    >
      <Outlet />
    </AppShell>
  );
}
