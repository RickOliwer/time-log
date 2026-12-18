import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
  type Table as TableModel,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { ConfirmActionButton } from "#/components/confirm-action-button.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import {
  cancelInvitationFn,
  changeMemberRoleFn,
  removeMemberFn,
  resendInvitationFn,
} from "#/server/org-admins.fn.ts";
import type { InvitationRow, MemberRow } from "#/server/org-admins.ts";

function roleName(role: string): string {
  return role === "owner" ? "Ägare" : "Administratör";
}

/** A calendar date in Sweden, from an ISO time. Fixed format, so server and browser agree. */
function swedishDate(iso: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(new Date(iso));
}

/** Draws a table, or one line saying it is empty. */
function PeopleTableView<Row>({ table, empty }: { table: TableModel<Row>; empty: string }) {
  const columnCount = table.getAllLeafColumns().length;
  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((headerGroup) => (
          <TableRow key={headerGroup.id}>
            {headerGroup.headers.map((header) => (
              <TableHead key={header.id}>
                {flexRender(header.column.columnDef.header, header.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={columnCount} className="text-muted-foreground h-24 text-center">
              {empty}
            </TableCell>
          </TableRow>
        ) : (
          table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}

const member = createColumnHelper<MemberRow>();

/** The org's owner and admins. The owner can change the others' roles and remove them. */
export function MembersTable({
  members,
  canManage,
  myEmail,
}: {
  members: readonly MemberRow[];
  canManage: boolean;
  myEmail: string;
}) {
  const columns = useMemo(
    () => [
      member.accessor("name", {
        header: "Namn",
        cell: ({ row }) =>
          row.original.email === myEmail ? `${row.original.name} (du)` : row.original.name,
      }),
      member.accessor("email", { header: "E-post" }),
      member.accessor("role", {
        header: "Roll",
        cell: ({ getValue }) => (
          <Badge variant={getValue() === "owner" ? "default" : "secondary"}>
            {roleName(getValue())}
          </Badge>
        ),
      }),
      member.accessor("joinedAt", {
        header: "Med sedan",
        cell: ({ getValue }) => swedishDate(getValue()),
      }),
      member.display({
        id: "actions",
        header: () => <span className="sr-only">Åtgärder</span>,
        cell: ({ row }) => {
          const person = row.original;
          if (!canManage || person.email === myEmail) return null;
          const toOwner = person.role !== "owner";
          return (
            <div className="flex justify-end gap-2">
              <ConfirmActionButton
                label={toOwner ? "Gör till ägare" : "Gör till administratör"}
                title={
                  toOwner
                    ? `Gör ${person.name} till ägare?`
                    : `Gör ${person.name} till administratör?`
                }
                description={
                  toOwner
                    ? "En ägare kan bjuda in och ta bort administratörer, och ändra deras roller."
                    : "En administratör sköter kunderna och timbankerna, men kan inte bjuda in eller ta bort någon."
                }
                confirmLabel={toOwner ? "Gör till ägare" : "Gör till administratör"}
                run={() =>
                  changeMemberRoleFn({
                    data: { memberId: person.id, role: toOwner ? "owner" : "admin" },
                  })
                }
              />
              <ConfirmActionButton
                label="Ta bort"
                title={`Ta bort ${person.name}?`}
                description={`${person.name} (${person.email}) loggas ut direkt och kan inte logga in igen. Det arbete de har loggat ligger kvar.`}
                confirmLabel="Ta bort"
                destructive
                run={() => removeMemberFn({ data: { memberId: person.id } })}
              />
            </div>
          );
        },
      }),
    ],
    [canManage, myEmail],
  );

  const data = useMemo(() => [...members], [members]);
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });
  return <PeopleTableView table={table} empty="Inga administratörer." />;
}

const invite = createColumnHelper<InvitationRow>();

/** Invitations nobody has answered yet. The owner can send one again, or withdraw it. */
export function InvitationsTable({
  invitations,
  canManage,
  now,
}: {
  invitations: readonly InvitationRow[];
  canManage: boolean;
  /** ISO time the page was loaded, so server and browser agree on what has expired. */
  now: string;
}) {
  const columns = useMemo(
    () => [
      invite.accessor("email", { header: "E-post" }),
      invite.accessor("role", {
        header: "Roll",
        cell: ({ getValue }) => roleName(getValue()),
      }),
      invite.accessor("expiresAt", {
        header: "Gäller till",
        cell: ({ getValue }) =>
          getValue() <= now ? (
            <Badge variant="outline">Har gått ut</Badge>
          ) : (
            swedishDate(getValue())
          ),
      }),
      invite.display({
        id: "actions",
        header: () => <span className="sr-only">Åtgärder</span>,
        cell: ({ row }) => {
          const sent = row.original;
          if (!canManage) return null;
          return (
            <div className="flex justify-end gap-2">
              <ConfirmActionButton
                label="Skicka igen"
                title={`Skicka inbjudan till ${sent.email} igen?`}
                description="Ett nytt mejl skickas, och länken gäller en vecka från nu."
                confirmLabel="Skicka igen"
                run={() => resendInvitationFn({ data: { invitationId: sent.id } })}
              />
              <ConfirmActionButton
                label="Dra tillbaka"
                title={`Dra tillbaka inbjudan till ${sent.email}?`}
                description="Länken i mejlet slutar fungera."
                confirmLabel="Dra tillbaka"
                destructive
                run={() => cancelInvitationFn({ data: { invitationId: sent.id } })}
              />
            </div>
          );
        },
      }),
    ],
    [canManage, now],
  );

  const data = useMemo(() => [...invitations], [invitations]);
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });
  return <PeopleTableView table={table} empty="Inga obesvarade inbjudningar." />;
}
