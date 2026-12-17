import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useMemo } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { formatSek } from "#/lib/format.ts";
import type { InvoicePlan, OvertimeLine } from "#/server/invoicing.ts";

const column = createColumnHelper<OvertimeLine>();

/** The overtime an invoice covers, one row per piece of work. */
export function OvertimeLinesTable({ lines }: { lines: readonly OvertimeLine[] }) {
  const data = useMemo(() => [...lines], [lines]);
  const columns = useMemo(
    () => [
      column.accessor("workDate", { header: "Datum" }),
      column.accessor("description", {
        header: "Beskrivning",
        cell: ({ getValue }) => <span className="whitespace-pre-wrap">{getValue()}</span>,
      }),
      column.accessor("overtimeMinutes", {
        header: "Övertid",
        cell: ({ getValue }) => formatDuration(getValue()),
      }),
    ],
    [],
  );
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (line) => line.entryId,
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
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getVisibleCells().map((cell) => (
              <TableCell key={cell.id}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** What invoicing through the chosen date would cover, or why there is nothing to invoice. */
export function InvoicePreview({ plan }: { plan: InvoicePlan | { ok: false; message: string } }) {
  if (!plan.ok) {
    return (
      <p role="status" className="text-muted-foreground">
        {plan.message}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p role="status" className="font-medium">
        {formatDuration(plan.minutes)} × {formatSek(plan.rateSek)} = {formatSek(plan.amountSek)}{" "}
        exkl. moms
      </p>
      <OvertimeLinesTable lines={plan.lines} />
    </div>
  );
}
