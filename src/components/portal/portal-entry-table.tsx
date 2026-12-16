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
import { formatHours } from "#/lib/format.ts";
import type { PortalView } from "#/server/portal-view.ts";

type Entry = PortalView["entries"][number];

const column = createColumnHelper<Entry>();

/** Columns left out on a phone: their content is shown inside another cell there. */
const HIDDEN_ON_PHONE = new Set(["minutesWorked"]);
const PHONE_HIDDEN_CLASS = "hidden sm:table-cell";

/** Cells that must stay on one line, so a date is never split. The rest may wrap on a phone. */
const NO_WRAP = new Set(["workDate"]);

export function PortalEntryTable({ entries }: { entries: PortalView["entries"] }) {
  const data = useMemo(() => [...entries], [entries]);

  const columns = useMemo(
    () => [
      column.accessor("workDate", { header: "Datum" }),
      column.accessor("description", {
        header: "Utfört arbete",
        cell: ({ row }) => (
          <>
            <span className="whitespace-pre-wrap">{row.original.description}</span>
            {/* On a phone the time column is hidden, so the time is shown here instead. */}
            <span className="text-muted-foreground block text-sm sm:hidden">
              {formatDuration(row.original.minutesWorked)}
            </span>
          </>
        ),
      }),
      column.accessor("minutesWorked", {
        header: "Tid",
        cell: ({ getValue }) => formatDuration(getValue()),
      }),
      column.accessor("billedHours", {
        header: "Debiteras",
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-2">
            {formatHours(row.original.billedHours)}
            {row.original.overtimeHours > 0 && (
              <Badge variant="destructive">{formatHours(row.original.overtimeHours)} övertid</Badge>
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
              <TableHead
                key={header.id}
                className={cn(
                  "px-1 sm:px-2",
                  HIDDEN_ON_PHONE.has(header.column.id) && PHONE_HIDDEN_CLASS,
                )}
              >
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
                    HIDDEN_ON_PHONE.has(cell.column.id) && PHONE_HIDDEN_CLASS,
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
