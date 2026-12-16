import { z } from "zod";

import { MAX_MINUTES_PER_ENTRY } from "#/lib/duration.ts";

/** Whole hours or minutes typed into a box. Empty means 0. */
function part(options: { invalid: string; max: number; tooBig: string }) {
  return z
    .string()
    .trim()
    .regex(/^\d*$/, options.invalid)
    .transform((value) => (value === "" ? 0 : Number(value)))
    .pipe(z.number().max(options.max, options.tooBig));
}

/**
 * One piece of work. The form holds hours and minutes as text, the server gets
 * `minutesWorked`. Every started hour is billed: that is the ledger's job, so the number of
 * billed hours is never taken from the form.
 */
export const timeEntrySchema = z
  .object({
    workDate: z.iso.date("Ange ett giltigt datum"),
    hours: part({ invalid: "Ange hela timmar", max: 24, tooBig: "Högst 24 timmar" }),
    minutes: part({ invalid: "Ange hela minuter", max: 59, tooBig: "Minuter kan vara 0–59" }),
    description: z
      .string()
      .trim()
      .min(1, "Beskriv arbetet")
      .max(500, "Beskrivningen får vara högst 500 tecken"),
  })
  .superRefine((value, context) => {
    const total = value.hours * 60 + value.minutes;
    if (total < 1) {
      context.addIssue({
        code: "custom",
        path: ["minutes"],
        message: "Ange hur länge du arbetade",
      });
    } else if (total > MAX_MINUTES_PER_ENTRY) {
      context.addIssue({ code: "custom", path: ["hours"], message: "Högst 24 timmar per post" });
    }
  })
  .transform(({ hours, minutes, ...rest }) => ({ ...rest, minutesWorked: hours * 60 + minutes }));

const id = z.string().min(1);

export const addTimeEntrySchema = z.object({ customerId: id, entry: timeEntrySchema });
export const updateTimeEntrySchema = z.object({
  customerId: id,
  entryId: id,
  entry: timeEntrySchema,
});
export const deleteTimeEntrySchema = z.object({ customerId: id, entryId: id });

export type TimeEntryFormValues = z.input<typeof timeEntrySchema>;
