CREATE TABLE "customer" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"org_nr" text,
	"hourly_rate_sek" integer DEFAULT 1250 NOT NULL,
	"low_balance_threshold_hours" integer DEFAULT 5 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_name_not_blank" CHECK (length(btrim("name")) > 0),
	CONSTRAINT "customer_hourly_rate_not_negative" CHECK ("hourly_rate_sek" >= 0),
	CONSTRAINT "customer_threshold_not_negative" CHECK ("low_balance_threshold_hours" >= 0)
);
--> statement-breakpoint
CREATE TABLE "low_balance_alert" (
	"id" text PRIMARY KEY,
	"customer_id" text NOT NULL,
	"timebank_id" text NOT NULL,
	"kind" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "low_balance_alert_once_per_bank" UNIQUE("timebank_id","kind"),
	CONSTRAINT "low_balance_alert_kind_valid" CHECK ("kind" in ('low', 'empty'))
);
--> statement-breakpoint
CREATE TABLE "overtime_invoice" (
	"id" text PRIMARY KEY,
	"customer_id" text NOT NULL,
	"hours" integer NOT NULL,
	"rate_sek" integer NOT NULL,
	"amount_sek" integer NOT NULL,
	"invoice_ref" text,
	"invoiced_through" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "overtime_invoice_hours_positive" CHECK ("hours" > 0),
	CONSTRAINT "overtime_invoice_rate_not_negative" CHECK ("rate_sek" >= 0),
	CONSTRAINT "overtime_invoice_amount_is_hours_times_rate" CHECK ("amount_sek" = "hours" * "rate_sek")
);
--> statement-breakpoint
CREATE TABLE "time_entry" (
	"id" text PRIMARY KEY,
	"customer_id" text NOT NULL,
	"work_date" date NOT NULL,
	"minutes_worked" integer NOT NULL,
	"billed_hours" integer NOT NULL,
	"description" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "time_entry_minutes_positive" CHECK ("minutes_worked" > 0),
	CONSTRAINT "time_entry_billed_hours_rounded_up" CHECK ("billed_hours" = ("minutes_worked" + 59) / 60),
	CONSTRAINT "time_entry_description_not_blank" CHECK (length(btrim("description")) > 0)
);
--> statement-breakpoint
CREATE TABLE "timebank" (
	"id" text PRIMARY KEY,
	"customer_id" text NOT NULL,
	"hours" integer NOT NULL,
	"price_sek" integer NOT NULL,
	"purchased_at" date NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "timebank_hours_positive" CHECK ("hours" > 0),
	CONSTRAINT "timebank_price_not_negative" CHECK ("price_sek" >= 0)
);
--> statement-breakpoint
CREATE INDEX "low_balance_alert_customer_idx" ON "low_balance_alert" ("customer_id");--> statement-breakpoint
CREATE INDEX "overtime_invoice_customer_idx" ON "overtime_invoice" ("customer_id","invoiced_through");--> statement-breakpoint
CREATE INDEX "time_entry_customer_date_idx" ON "time_entry" ("customer_id","work_date");--> statement-breakpoint
CREATE INDEX "timebank_customer_idx" ON "timebank" ("customer_id");--> statement-breakpoint
ALTER TABLE "low_balance_alert" ADD CONSTRAINT "low_balance_alert_customer_id_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "low_balance_alert" ADD CONSTRAINT "low_balance_alert_timebank_id_timebank_id_fkey" FOREIGN KEY ("timebank_id") REFERENCES "timebank"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "overtime_invoice" ADD CONSTRAINT "overtime_invoice_customer_id_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "time_entry" ADD CONSTRAINT "time_entry_customer_id_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "timebank" ADD CONSTRAINT "timebank_customer_id_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT;