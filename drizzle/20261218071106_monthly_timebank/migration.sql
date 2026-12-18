ALTER TABLE "customer" ADD COLUMN "monthly_hours" integer;--> statement-breakpoint
ALTER TABLE "customer" ADD COLUMN "monthly_price_sek" integer;--> statement-breakpoint
ALTER TABLE "customer" ADD COLUMN "monthly_from_month" text;--> statement-breakpoint
ALTER TABLE "timebank" ADD COLUMN "month" text;--> statement-breakpoint
ALTER TABLE "timebank" ADD CONSTRAINT "timebank_one_per_month" UNIQUE("customer_id","month");--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_monthly_all_or_nothing" CHECK (num_nulls("monthly_hours", "monthly_price_sek", "monthly_from_month") in (0, 3));--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_monthly_hours_positive" CHECK ("monthly_hours" > 0);--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_monthly_price_not_negative" CHECK ("monthly_price_sek" >= 0);--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_monthly_from_is_month" CHECK ("monthly_from_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');--> statement-breakpoint
ALTER TABLE "timebank" ADD CONSTRAINT "timebank_month_is_month" CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');