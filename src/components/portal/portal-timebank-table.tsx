import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { cn } from "#/lib/utils.ts";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { formatHours, formatSek } from "#/lib/format.ts";
import type { PortalView } from "#/server/portal-view.ts";

type Bank = PortalView["timebanks"][number];

const column = createColumnHelper<Bank>();

/** Left out on a phone: "Kvar" already says "X av Y", so the size of the timbank is not lost. */
const HIDDEN_ON_PHONE = new Set(["hours"]);
const PHONE_HIDDEN_CLASS = "hidden sm:table-cell";

/** Cells that must stay on one line, so a date is never split. The rest may wrap on a phone. */
const NO_WRAP = new Set(["purchasedAt", "left"]);

export function PortalTimebankTable({ timebanks }: { timebanks: PortalView["timebanks"] }) {
  const data = useMemo(() => [...timebanks], [timebanks]);

  const columns = useMemo(
    () => [
      column.accessor("purchasedAt", { header: "Köpt" }),
      column.accessor("hours", {
        header: "Timmar",
        cell: ({ getValue }) => formatHours(getValue()),
      }),
      column.display({
        id: "left",
        header: "Kvar",
        cell: ({ row }) =>
          `${formatDuration(row.original.remainingMinutes)} av ${formatHours(row.original.hours)}`,
      }),
      column.accessor("priceSek", {
        header: "Pris",
        cell: ({ getValue }) => `${formatSek(getValue())} exkl. moms`,
      }),
    ],
    [],
  );

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (bank) => bank.id,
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
              Inga timbanker ännu.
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
