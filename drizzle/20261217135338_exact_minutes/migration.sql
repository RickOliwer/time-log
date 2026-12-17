ALTER TABLE "overtime_invoice" DROP CONSTRAINT "overtime_invoice_hours_positive";--> statement-breakpoint
ALTER TABLE "overtime_invoice" DROP CONSTRAINT "overtime_invoice_amount_is_hours_times_rate";--> statement-breakpoint
ALTER TABLE "time_entry" DROP CONSTRAINT "time_entry_billed_hours_rounded_up";--> statement-breakpoint
ALTER TABLE "overtime_invoice" ADD COLUMN "minutes" integer;--> statement-breakpoint
-- Invoices from before were in whole hours.
UPDATE "overtime_invoice" SET "minutes" = "hours" * 60 WHERE "minutes" IS NULL;--> statement-breakpoint
ALTER TABLE "overtime_invoice" ALTER COLUMN "hours" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "time_entry" ALTER COLUMN "billed_hours" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "overtime_invoice" ADD CONSTRAINT "overtime_invoice_minutes_positive" CHECK ("minutes" > 0);--> statement-breakpoint
ALTER TABLE "overtime_invoice" ADD CONSTRAINT "overtime_invoice_amount_is_minutes_times_rate" CHECK ("minutes" is null or "amount_sek" = ("minutes" * "rate_sek" + 30) / 60);--> statement-breakpoint
ALTER TABLE "overtime_invoice" ADD CONSTRAINT "overtime_invoice_has_time" CHECK ("minutes" is not null or "hours" is not null);