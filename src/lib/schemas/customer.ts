import { z } from "zod";

/**
 * Whole numbers typed into a form arrive as text. The schema turns them into numbers, and the same
 * schema checks them on the server, so the rules live in one place. `z.input` is the text a form
 * holds, `z.output` is what the server works with.
 */
function wholeNumber(options: {
  missing: string;
  invalid: string;
  min: number;
  max: number;
  tooSmall: string;
}) {
  return z
    .string()
    .trim()
    .min(1, options.missing)
    .regex(/^\d+$/, options.invalid)
    .transform(Number)
    .pipe(
      z
        .number()
        .min(options.min, options.tooSmall)
        .max(options.max, `Högst ${options.max.toLocaleString("sv-SE")}`),
    );
}

/** Empty text means "nothing", and is stored as null. */
function optionalText(maxLength: number, tooLong: string) {
  return z
    .string()
    .trim()
    .max(maxLength, tooLong)
    .transform((value) => (value === "" ? null : value));
}

export const customerSchema = z.object({
  name: z.string().trim().min(1, "Ange kundens namn").max(120, "Namnet får vara högst 120 tecken"),
  orgNr: optionalText(20, "Organisationsnumret får vara högst 20 tecken"),
  hourlyRateSek: wholeNumber({
    missing: "Ange timpris i kronor",
    invalid: "Ange timpriset i hela kronor",
    min: 0,
    max: 100_000,
    tooSmall: "Timpriset kan inte vara negativt",
  }),
  lowBalanceThresholdHours: wholeNumber({
    missing: "Ange en gräns i timmar",
    invalid: "Ange gränsen i hela timmar",
    min: 0,
    max: 1_000,
    tooSmall: "Gränsen kan inte vara negativ",
  }),
  alertContacts: z.boolean(),
});

export const timebankSchema = z.object({
  hours: wholeNumber({
    missing: "Ange antal timmar",
    invalid: "Ange antal hela timmar",
    min: 1,
    max: 10_000,
    tooSmall: "Timbanken måste ha minst 1 timme",
  }),
  priceSek: wholeNumber({
    missing: "Ange priset i kronor",
    invalid: "Ange priset i hela kronor",
    min: 0,
    max: 10_000_000,
    tooSmall: "Priset kan inte vara negativt",
  }),
  purchasedAt: z.iso.date("Ange ett giltigt datum"),
  note: optionalText(200, "Anteckningen får vara högst 200 tecken"),
});

/** The monthly timbank: hours and price each month, from a month (`YYYY-MM`) on. */
export const monthlyTimebankSchema = z.object({
  hours: wholeNumber({
    missing: "Ange antal timmar i månaden",
    invalid: "Ange antal hela timmar",
    min: 1,
    max: 744,
    tooSmall: "Minst 1 timme i månaden",
  }),
  priceSek: wholeNumber({
    missing: "Ange priset per månad i kronor",
    invalid: "Ange priset i hela kronor",
    min: 0,
    max: 10_000_000,
    tooSmall: "Priset kan inte vara negativt",
  }),
  fromMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Ange en giltig startmånad"),
});

export type MonthlyTimebankFormValues = z.input<typeof monthlyTimebankSchema>;

const id = z.string().min(1);

export const customerIdSchema = z.object({ customerId: id });
export const updateCustomerSchema = customerSchema.extend({ customerId: id });
export const addTimebankSchema = timebankSchema.extend({ customerId: id });
export const updateTimebankSchema = timebankSchema.extend({ customerId: id, timebankId: id });
export const deleteTimebankSchema = z.object({ customerId: id, timebankId: id });

export type CustomerFormValues = z.input<typeof customerSchema>;
export type TimebankFormValues = z.input<typeof timebankSchema>;
export const setMonthlyTimebankSchema = monthlyTimebankSchema.extend({ customerId: id });
