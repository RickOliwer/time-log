import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { DeleteContactButton } from "#/components/customers/delete-contact-button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import type { ContactRow } from "#/server/contacts.ts";

const column = createColumnHelper<ContactRow>();

export function ContactTable({
  customerId,
  contacts,
}: {
  customerId: string;
  contacts: readonly ContactRow[];
}) {
  const data = useMemo(() => [...contacts], [contacts]);

  const columns = useMemo(
    () => [
      column.accessor("name", { header: "Namn" }),
      column.accessor("email", { header: "E-post" }),
      column.display({
        id: "actions",
        header: () => <span className="sr-only">Åtgärder</span>,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <DeleteContactButton customerId={customerId} contact={row.original} />
          </div>
        ),
      }),
    ],
    [customerId],
  );

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (contact) => contact.id,
  });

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
            <TableCell colSpan={columns.length} className="text-muted-foreground h-24 text-center">
              Ingen kontaktperson ännu. Utan kontakter kan ingen logga in och se timbanken.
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
