import { createFileRoute, useRouter } from "@tanstack/react-router";

import { InviteAdminForm } from "#/components/org/invite-admin-form.tsx";
import { InvitationsTable, MembersTable } from "#/components/org/org-people-tables.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import type { InviteAdminFormValues } from "#/lib/schemas/org.ts";
import { inviteAdminFn, listOrgPeopleFn } from "#/server/org-admins.fn.ts";

export const Route = createFileRoute("/admin/administratorer")({
  loader: () => listOrgPeopleFn(),
  head: () => ({ meta: [{ title: "Administratörer · Timbank" }] }),
  component: AdminsPage,
});

function AdminsPage() {
  const { members, invitations, canManage, myEmail, now } = Route.useLoaderData();
  const router = useRouter();

  async function invite(values: InviteAdminFormValues): Promise<string | undefined> {
    const result = await inviteAdminFn({ data: values });
    return result.ok ? undefined : result.message;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Administratörer</h1>
        <p className="text-muted-foreground">
          {canManage
            ? "De som sköter kunderna och timbankerna. Som ägare bjuder du in och tar bort administratörer."
            : "De som sköter kunderna och timbankerna. Bara en ägare kan bjuda in eller ta bort någon."}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">I organisationen</CardTitle>
        </CardHeader>
        <CardContent>
          <MembersTable members={members} canManage={canManage} myEmail={myEmail} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Obesvarade inbjudningar</CardTitle>
        </CardHeader>
        <CardContent>
          <InvitationsTable invitations={invitations} canManage={canManage} now={now} />
        </CardContent>
      </Card>

      {canManage && (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="text-xl">Bjud in en administratör</CardTitle>
          </CardHeader>
          <CardContent>
            <InviteAdminForm save={invite} onSaved={() => router.invalidate()} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
