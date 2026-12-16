import { z } from "zod";

import { customerIdSchema } from "./customer.ts";

/**
 * A person at a customer who may see the company's timbank. They have no password: they ask for a
 * login link at the login page, and the link only works for an address that is in this list.
 */
export const contactSchema = z.object({
  name: z.string().trim().min(1, "Ange namn").max(120, "Namnet får vara högst 120 tecken"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Ange en giltig e-postadress").max(254, "Adressen är för lång")),
});

export const addContactSchema = customerIdSchema.extend({ contact: contactSchema });

export const removeContactSchema = customerIdSchema.extend({
  contactId: z.string().min(1),
});

export type ContactFormValues = z.input<typeof contactSchema>;
