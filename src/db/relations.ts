import { defineRelations } from "drizzle-orm";

import * as schema from "./schema.ts";

export const relations = defineRelations(schema, (r) => ({
  customer: {
    timebanks: r.many.timebank(),
    timeEntries: r.many.timeEntry(),
    overtimeInvoices: r.many.overtimeInvoice(),
  },
  timebank: {
    customer: r.one.customer({ from: r.timebank.customerId, to: r.customer.id }),
    lowBalanceAlerts: r.many.lowBalanceAlert(),
  },
  timeEntry: {
    customer: r.one.customer({ from: r.timeEntry.customerId, to: r.customer.id }),
  },
  overtimeInvoice: {
    customer: r.one.customer({ from: r.overtimeInvoice.customerId, to: r.customer.id }),
  },
  lowBalanceAlert: {
    timebank: r.one.timebank({ from: r.lowBalanceAlert.timebankId, to: r.timebank.id }),
  },
}));
