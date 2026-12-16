import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";

import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { TimeEntryForm } from "#/components/customers/time-entry-form.tsx";
import { Alert, AlertDescription } from "#/components/ui/alert.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { partsFromMinutes } from "#/lib/duration.ts";
import type { TimeEntryFormValues } from "#/lib/schemas/time-entry.ts";
import { getCustomer } from "#/server/customers.fn.ts";
import { updateTimeEntryFn } from "#/server/time-entries.fn.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/tid/$entryId")({
  loader: async ({ params }) => {
    const detail = await getCustomer({ data: { customerId: params.customerId } });
    // Only work logged for this customer counts: an id from another customer is "not found".
    const entry = detail.entries.find((candidate) => candidate.id === params.entryId);
    if (!entry) throw notFound();
    return { customer: detail.customer, entry };
  },
  notFoundComponent: CustomerNotFound,
  head: () => ({ meta: [{ title: "Ändra arbete · Timbank" }] }),
  component: EditTimeEntry,
});

function EditTimeEntry() {
  const { customer, entry } = Route.useLoaderData();
  const router = useRouter();

  async function save(values: TimeEntryFormValues): Promise<string | undefined> {
    const result = await updateTimeEntryFn({
      data: { customerId: customer.id, entryId: entry.id, entry: values },
    });
    return result.ok ? undefined : result.message;
  }

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <Link
        to="/admin/kunder/$customerId"
        params={{ customerId: customer.id }}
        className="text-muted-foreground text-sm underline-offset-4 hover:underline"
      >
        ← {customer.name}
      </Link>
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Ändra arbete</CardTitle>
        </CardHeader>
        <CardContent>
          {entry.locked ? (
            <Alert role="status">
              <AlertDescription>
                Arbetet ligger i en period som redan är fakturerad och kan inte ändras.
              </AlertDescription>
            </Alert>
          ) : (
            <TimeEntryForm
              defaultValues={{
                workDate: entry.workDate,
                ...partsFromMinutes(entry.minutesWorked),
                description: entry.description,
              }}
              submitLabel="Spara"
              save={save}
              onSaved={() =>
                router.navigate({
                  to: "/admin/kunder/$customerId",
                  params: { customerId: customer.id },
                })
              }
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
