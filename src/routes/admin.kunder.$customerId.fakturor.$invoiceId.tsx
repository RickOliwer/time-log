import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";

import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { InvoiceBasisView } from "#/components/customers/invoice-basis-view.tsx";
import { InvoiceRefForm } from "#/components/customers/invoice-ref-form.tsx";
import { SendInvoiceBasisButton } from "#/components/customers/send-invoice-basis-button.tsx";
import { Alert, AlertDescription } from "#/components/ui/alert.tsx";
import { buttonVariants } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import type { InvoiceRefFormValues } from "#/lib/schemas/invoice.ts";
import { getInvoiceBasisFn, sendInvoiceBasisFn, updateInvoiceRefFn } from "#/server/invoices.fn.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/fakturor/$invoiceId")({
  loader: async ({ params }) => {
    // Only an invoice of this customer counts: an id from another customer is "not found".
    const loaded = await getInvoiceBasisFn({
      data: { customerId: params.customerId, invoiceId: params.invoiceId },
    });
    if (!loaded) throw notFound();
    return loaded;
  },
  notFoundComponent: CustomerNotFound,
  head: () => ({ meta: [{ title: "Fakturaunderlag · Timbank" }] }),
  component: InvoiceBasisPage,
});

function InvoiceBasisPage() {
  const { invoice, basis, problem, sendTo } = Route.useLoaderData();
  const { customerId } = Route.useParams();
  const router = useRouter();

  async function saveRef(values: InvoiceRefFormValues): Promise<string | undefined> {
    const result = await updateInvoiceRefFn({
      data: { customerId, invoiceId: invoice.id, invoice: values },
    });
    return result.ok ? undefined : result.message;
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Link
        to="/admin/kunder/$customerId"
        params={{ customerId }}
        className="text-muted-foreground text-sm underline-offset-4 hover:underline"
      >
        ← {basis.company}
      </Link>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Fakturaunderlag</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <InvoiceBasisView basis={basis} />

          <div className="flex flex-col gap-3">
            <p role="status" className="text-muted-foreground text-sm">
              {invoice.basisSentOn
                ? `Skickat till faktureringen ${invoice.basisSentOn}.`
                : "Underlaget har inte skickats än."}
            </p>
            {problem ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{problem}</AlertDescription>
              </Alert>
            ) : (
              <SendInvoiceBasisButton
                sendTo={sendTo}
                sentOn={invoice.basisSentOn}
                send={() => sendInvoiceBasisFn({ data: { customerId, invoiceId: invoice.id } })}
              />
            )}
            <a
              href={`/api/fakturor/${encodeURIComponent(customerId)}/${encodeURIComponent(invoice.id)}/csv`}
              download
              className={buttonVariants({ variant: "link", size: "sm" })}
            >
              Ladda ner som CSV
            </a>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Fakturanummer</CardTitle>
        </CardHeader>
        <CardContent>
          <InvoiceRefForm
            defaultValues={{ invoiceRef: invoice.invoiceRef ?? "" }}
            save={saveRef}
            onSaved={() => router.invalidate()}
          />
        </CardContent>
      </Card>
    </div>
  );
}
