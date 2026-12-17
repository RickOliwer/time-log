import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { cn } from "#/lib/utils.ts";

import { Badge } from "#/components/ui/badge.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatDuration } from "#/lib/duration.ts";
import type { PortalView } from "#/server/portal-view.ts";

type Entry = PortalView["entries"][number];

const column = createColumnHelper<Entry>();

/** Cells that must stay on one line, so a date is never split. The rest may wrap on a phone. */
const NO_WRAP = new Set(["workDate"]);

export function PortalEntryTable({ entries }: { entries: PortalView["entries"] }) {
  const data = useMemo(() => [...entries], [entries]);

  const columns = useMemo(
    () => [
      column.accessor("workDate", { header: "Datum" }),
      column.accessor("description", {
        header: "Utfört arbete",
        cell: ({ getValue }) => <span className="whitespace-pre-wrap">{getValue()}</span>,
      }),
      // The exact time worked, which is what is drawn from the timbank.
      column.accessor("minutesWorked", {
        header: "Tid",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-2">
            {formatDuration(row.original.minutesWorked)}
            {row.original.overtimeMinutes > 0 && (
              <Badge variant="destructive">
                {formatDuration(row.original.overtimeMinutes)} övertid
              </Badge>
            )}
          </div>
        ),
      }),
    ],
    [],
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
              <TableHead key={header.id} className="px-1 sm:px-2">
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
              Ingen tid har använts ännu.
            </TableCell>
          </TableRow>
        ) : (
          table.getRowModel().rows.map((row) => (
            <TableRow key={row.id}>
              {row.getVisibleCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className={cn(
                    NO_WRAP.has(cell.column.id) ? "whitespace-nowrap" : "whitespace-normal",
                    "px-1 sm:px-2",
                  )}
                >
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
