import { Link } from "@tanstack/react-router";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { DeleteTimeEntryButton } from "#/components/customers/delete-time-entry-button.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { buttonVariants } from "#/components/ui/button.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { formatHours } from "#/lib/format.ts";
import type { TimeEntryRow } from "#/server/customers.ts";

const column = createColumnHelper<TimeEntryRow>();

export function TimeEntryTable({
  customerId,
  entries,
}: {
  customerId: string;
  entries: readonly TimeEntryRow[];
}) {
  const data = useMemo(() => [...entries], [entries]);

  const columns = useMemo(
    () => [
      column.accessor("workDate", { header: "Datum" }),
      column.accessor("minutesWorked", {
        header: "Tid",
        cell: ({ getValue }) => formatDuration(getValue()),
      }),
      column.accessor("billedHours", {
        header: "Debiteras",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            {formatHours(row.original.billedHours)}
            {row.original.overtimeHours > 0 && (
              <Badge variant="destructive">{formatHours(row.original.overtimeHours)} övertid</Badge>
            )}
          </div>
        ),
      }),
      column.accessor("description", {
        header: "Beskrivning",
        cell: ({ getValue }) => <span className="whitespace-pre-wrap">{getValue()}</span>,
      }),
      column.display({
        id: "actions",
        header: () => <span className="sr-only">Åtgärder</span>,
        cell: ({ row }) => {
          const entry = row.original;
          if (entry.locked) return <Badge variant="outline">Fakturerad period</Badge>;
          return (
            <div className="flex justify-end gap-2">
              <Link
                to="/admin/kunder/$customerId/tid/$entryId"
                params={{ customerId, entryId: entry.id }}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Ändra
              </Link>
              <DeleteTimeEntryButton customerId={customerId} entry={entry} />
            </div>
          );
        },
      }),
    ],
    [customerId],
  );

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (entry) => entry.id,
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
              Ingen tid loggad ännu.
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
