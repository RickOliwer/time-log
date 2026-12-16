import { createFileRoute, Link, useRouter } from "@tanstack/react-router";

import { ContactForm } from "#/components/customers/contact-form.tsx";
import { CustomerNotFound } from "#/components/customers/customer-not-found.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import type { ContactFormValues } from "#/lib/schemas/contact.ts";
import { addContactFn } from "#/server/contacts.fn.ts";
import { getCustomer } from "#/server/customers.fn.ts";

export const Route = createFileRoute("/admin/kunder/$customerId/kontakter/ny")({
  loader: ({ params }) => getCustomer({ data: { customerId: params.customerId } }),
  notFoundComponent: CustomerNotFound,
  head: () => ({ meta: [{ title: "Ny kontakt · Timbank" }] }),
  component: NewContact,
});

function NewContact() {
  const { customer } = Route.useLoaderData();
  const router = useRouter();

  async function save(values: ContactFormValues): Promise<string | undefined> {
    const result = await addContactFn({ data: { customerId: customer.id, contact: values } });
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
          <CardTitle className="text-xl">Ny kontakt</CardTitle>
        </CardHeader>
        <CardContent>
          <ContactForm
            save={save}
            onSaved={() =>
              router.navigate({
                to: "/admin/kunder/$customerId",
                params: { customerId: customer.id },
              })
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
