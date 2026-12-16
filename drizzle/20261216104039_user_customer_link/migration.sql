-- Hand-written: the Better Auth schema is generated and can't hold these.
-- A contact belongs to a customer company. A company with history is archived, never deleted.
ALTER TABLE "user" ADD CONSTRAINT "user_customer_id_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE RESTRICT;--> statement-breakpoint
-- A customer login without a company would see nothing, or worse, so the database refuses it.
ALTER TABLE "user" ADD CONSTRAINT "user_customer_role_has_customer" CHECK ("role" <> 'customer' OR "customer_id" IS NOT NULL);--> statement-breakpoint
CREATE INDEX "user_customer_idx" ON "user" ("customer_id");
