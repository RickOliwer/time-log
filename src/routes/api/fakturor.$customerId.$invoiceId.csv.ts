import { createFileRoute } from "@tanstack/react-router";

import { db } from "#/db/index.ts";
import { AccessError } from "#/server/access.ts";
import { invoiceCsvFor } from "#/server/invoices.ts";
import { customerInOrg } from "#/server/org-queries.ts";
import { adminFromHeaders } from "#/server/session.ts";

/**
 * The basis for an overtime invoice, as a CSV file for the accounting program. Admins only: a
 * download is a plain HTTP request, so it checks the session itself like a server function does.
 */
async function handle({
  request,
  params,
}: {
  request: Request;
  params: { customerId: string; invoiceId: string };
}): Promise<Response> {
  try {
    const admin = await adminFromHeaders(request.headers);
    // Another org's customer is not found, just like one that does not exist.
    if (!(await customerInOrg(db, params.customerId, admin.organizationId))) {
      return new Response(null, { status: 404 });
    }
  } catch (error) {
    if (error instanceof AccessError) {
      return new Response(null, { status: error.code === "UNAUTHORIZED" ? 401 : 403 });
    }
    throw error;
  }

  const file = await invoiceCsvFor(params.customerId, params.invoiceId);
  if (!file) return new Response(null, { status: 404 });

  // The byte order mark makes Excel read å, ä and ö as UTF-8.
  return new Response(`﻿${file.csv}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export const Route = createFileRoute("/api/fakturor/$customerId/$invoiceId/csv")({
  server: { handlers: { GET: handle } },
});
