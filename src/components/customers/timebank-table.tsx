import { Link } from "@tanstack/react-router";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { DeleteTimebankButton } from "#/components/customers/delete-timebank-button.tsx";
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
import { formatHours, formatSek } from "#/lib/format.ts";
import type { TimebankRow } from "#/server/customers.ts";

const column = createColumnHelper<TimebankRow>();

export function TimebankTable({
  customerId,
  timebanks,
  monthlyFromMonth,
}: {
  customerId: string;
  timebanks: readonly TimebankRow[];
  /** The monthly timbank's start month, or null when it is off. */
  monthlyFromMonth: string | null;
}) {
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
      column.accessor("note", {
        header: "Anteckning",
        cell: ({ row }) =>
          row.original.note ?? (row.original.month ? `Månadstimbank ${row.original.month}` : "–"),
      }),
      column.display({
        id: "state",
        header: "Status",
        cell: ({ row }) =>
          row.original.locked ? (
            <Badge variant="outline">Fakturerad period</Badge>
          ) : row.original.usedMinutes > 0 ? (
            <Badge variant="secondary">Använd</Badge>
          ) : (
            "–"
          ),
      }),
      column.display({
        id: "actions",
        header: () => <span className="sr-only">Åtgärder</span>,
        cell: ({ row }) => {
          const bank = row.original;
          if (bank.locked) return null;
          // A month the monthly timbank covers would only be made again, so it can't be deleted.
          const madeByMonthly = Boolean(
            bank.month && monthlyFromMonth && bank.month >= monthlyFromMonth,
          );
          return (
            <div className="flex justify-end gap-2">
              <Link
                to="/admin/kunder/$customerId/timbanker/$timebankId"
                params={{ customerId, timebankId: bank.id }}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Ändra
              </Link>
              {bank.usedMinutes === 0 && !madeByMonthly && (
                <DeleteTimebankButton customerId={customerId} timebank={bank} />
              )}
            </div>
          );
        },
      }),
    ],
    [customerId, monthlyFromMonth],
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
              Ingen timbank ännu.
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
