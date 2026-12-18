import { createFileRoute, Link, useRouter } from "@tanstack/react-router";

import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { MonthlyTimebankForm } from "#/components/customers/monthly-timebank-form.tsx";
import { StopMonthlyTimebankButton } from "#/components/customers/stop-monthly-timebank-button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import { todayInSweden } from "#/lib/dates.ts";
import type { MonthlyTimebankFormValues } from "#/lib/schemas/customer.ts";
import { getCustomer, setMonthlyTimebankFn, stopMonthlyTimebankFn } from "#/server/customers.fn.ts";
import {
  DISCOUNT_FROM_HOURS,
  monthOf,
  suggestedMonthlyPriceSek,
} from "#/server/monthly-timebank.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/manadstimbank")({
  loader: async ({ params }) => {
    const detail = await getCustomer({ data: { customerId: params.customerId } });
    return { customer: detail.customer };
  },
  notFoundComponent: CustomerNotFound,
  head: () => ({ meta: [{ title: "Månadstimbank · Timbank" }] }),
  component: MonthlyTimebankPage,
});

function MonthlyTimebankPage() {
  const { customer } = Route.useLoaderData();
  const router = useRouter();
  const monthly = customer.monthly;

  const backToCustomer = () =>
    router.navigate({ to: "/admin/kunder/$customerId", params: { customerId: customer.id } });

  async function save(values: MonthlyTimebankFormValues): Promise<string | undefined> {
    const result = await setMonthlyTimebankFn({ data: { customerId: customer.id, ...values } });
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
          <CardTitle className="text-xl">
            {monthly ? "Ändra månadstimbank" : "Starta månadstimbank"}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {monthly && (
            <p className="text-muted-foreground text-sm">
              Ändringen gäller månader som inte har fått sin timbank än. Månader som redan har en
              timbank ändrar du under Timbanker.
            </p>
          )}
          <MonthlyTimebankForm
            defaultValues={
              monthly
                ? {
                    hours: String(monthly.hours),
                    priceSek: String(monthly.priceSek),
                    fromMonth: monthly.fromMonth,
                  }
                : {
                    hours: String(DISCOUNT_FROM_HOURS),
                    priceSek: String(
                      suggestedMonthlyPriceSek(DISCOUNT_FROM_HOURS, customer.hourlyRateSek),
                    ),
                    fromMonth: monthOf(todayInSweden()),
                  }
            }
            hourlyRateSek={customer.hourlyRateSek}
            submitLabel={monthly ? "Spara" : "Starta månadstimbank"}
            save={save}
            onSaved={backToCustomer}
          />
          {monthly && (
            <StopMonthlyTimebankButton
              stop={() => stopMonthlyTimebankFn({ data: { customerId: customer.id } })}
              onStopped={backToCustomer}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
