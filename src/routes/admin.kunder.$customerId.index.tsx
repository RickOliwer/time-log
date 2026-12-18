import { createFileRoute, Link, useRouter } from "@tanstack/react-router";

import { BackToCustomers } from "#/components/customers/back-link.tsx";
import { ContactTable } from "#/components/customers/contact-table.tsx";
import { CustomerForm } from "#/components/customers/customer-form.tsx";
import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { CustomerStatusBadge } from "#/components/customers/customer-status-badge.tsx";
import { InvoiceTable } from "#/components/customers/invoice-table.tsx";
import { TimebankTable } from "#/components/customers/timebank-table.tsx";
import { TimeEntryTable } from "#/components/customers/time-entry-table.tsx";
import { buttonVariants } from "#/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { formatDuration } from "#/lib/duration.ts";
import { formatSek } from "#/lib/format.ts";
import type { CustomerFormValues } from "#/lib/schemas/customer.ts";
import { listContactsFn } from "#/server/contacts.fn.ts";
import { getCustomer, updateCustomerFn } from "#/server/customers.fn.ts";
import { monthSplitText } from "#/server/monthly-timebank.ts";
import { listInvoicesFn } from "#/server/invoices.fn.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/")({
  loader: async ({ params }) => {
    const data = { customerId: params.customerId };
    const [detail, { contacts }, { invoices }] = await Promise.all([
      getCustomer({ data }),
      listContactsFn({ data }),
      listInvoicesFn({ data }),
    ]);
    return { ...detail, contacts, invoices };
  },
  notFoundComponent: CustomerNotFound,
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.customer.name ?? "Kund"} · Timbank` }],
  }),
  component: CustomerPage,
});

function CustomerPage() {
  const detail = Route.useLoaderData();
  const router = useRouter();
  const { customer, summary, timebanks, entries, contacts, invoices } = detail;

  async function save(values: CustomerFormValues): Promise<string | undefined> {
    const result = await updateCustomerFn({ data: { customerId: customer.id, ...values } });
    return result.ok ? undefined : result.message;
  }

  return (
    <div className="flex flex-col gap-6">
      <BackToCustomers />

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold">{customer.name}</h1>
          <CustomerStatusBadge status={summary.status} />
        </div>
        <p className="text-muted-foreground">
          {summary.status === "none"
            ? "Ingen timbank ännu."
            : summary.status === "error"
              ? "Uppgifterna stämmer inte. Kontrollera timbankerna."
              : summary.monthly?.thisMonth
                ? `Kvar: ${formatDuration(summary.remainingMinutes)}`
                : `Kvar: ${formatDuration(summary.remainingMinutes)} av ${formatDuration(summary.purchasedMinutes)}`}
        </p>
        {summary.monthly && monthSplitText(summary.monthly) && (
          <p className="text-muted-foreground text-sm">{monthSplitText(summary.monthly)}</p>
        )}
        {summary.uninvoicedOvertimeMinutes > 0 && (
          <p className="text-destructive">
            Ofakturerad övertid: {formatDuration(summary.uninvoicedOvertimeMinutes)} (
            {formatSek(summary.uninvoicedOvertimeSek)} exkl. moms)
          </p>
        )}
      </div>

      <Card id="timbanker" className="scroll-mt-20">
        <CardHeader className="flex-row items-center justify-between gap-4">
          <CardTitle className="text-xl">Timbanker</CardTitle>
          <Link
            to="/admin/kunder/$customerId/timbanker/ny"
            params={{ customerId: customer.id }}
            className={buttonVariants({ size: "sm" })}
          >
            Lägg till timbank
          </Link>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
            <p>
              <span className="font-medium">Månadstimbank: </span>
              {customer.monthly
                ? `${customer.monthly.hours} h i månaden för ${formatSek(customer.monthly.priceSek)} exkl. moms, från ${customer.monthly.fromMonth}. Timmar som inte används sparas till nästa månad.`
                : "Ingen. Timbankerna läggs till för hand."}
            </p>
            <Link
              to="/admin/kunder/$customerId/manadstimbank"
              params={{ customerId: customer.id }}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {customer.monthly ? "Ändra månadstimbank" : "Starta månadstimbank"}
            </Link>
          </div>
          <TimebankTable
            customerId={customer.id}
            timebanks={timebanks}
            monthlyFromMonth={customer.monthly?.fromMonth ?? null}
          />
        </CardContent>
      </Card>

      <Card id="tid" className="scroll-mt-20">
        <CardHeader className="flex-row items-center justify-between gap-4">
          <CardTitle className="text-xl">Arbetad tid</CardTitle>
          <Link
            to="/admin/kunder/$customerId/tid/ny"
            params={{ customerId: customer.id }}
            className={buttonVariants({ size: "sm" })}
          >
            Logga tid
          </Link>
        </CardHeader>
        <CardContent>
          <TimeEntryTable customerId={customer.id} entries={entries} />
        </CardContent>
      </Card>

      <Card id="fakturor" className="scroll-mt-20">
        <CardHeader className="flex-row items-center justify-between gap-4">
          <CardTitle className="text-xl">Fakturerad övertid</CardTitle>
          <Link
            to="/admin/kunder/$customerId/fakturor/ny"
            params={{ customerId: customer.id }}
            className={buttonVariants({ size: "sm" })}
          >
            Fakturera övertid
          </Link>
        </CardHeader>
        <CardContent>
          <InvoiceTable customerId={customer.id} invoices={invoices} />
        </CardContent>
      </Card>

      <Card id="kontakter" className="scroll-mt-20">
        <CardHeader className="flex-row items-center justify-between gap-4">
          <CardTitle className="text-xl">Kontaktpersoner</CardTitle>
          <Link
            to="/admin/kunder/$customerId/kontakter/ny"
            params={{ customerId: customer.id }}
            className={buttonVariants({ size: "sm" })}
          >
            Lägg till kontakt
          </Link>
        </CardHeader>
        <CardContent>
          <ContactTable customerId={customer.id} contacts={contacts} />
        </CardContent>
      </Card>

      <Card id="uppgifter" className="scroll-mt-20 max-w-xl">
        <CardHeader>
          <CardTitle className="text-xl">Kunduppgifter</CardTitle>
        </CardHeader>
        <CardContent>
          <CustomerForm
            defaultValues={{
              name: customer.name,
              orgNr: customer.orgNr ?? "",
              hourlyRateSek: String(customer.hourlyRateSek),
              lowBalanceThresholdHours: String(customer.lowBalanceThresholdHours),
              alertContacts: customer.alertContacts,
            }}
            submitLabel="Spara"
            showSaved
            save={save}
            onSaved={() => router.invalidate()}
          />
        </CardContent>
      </Card>
    </div>
  );
}
