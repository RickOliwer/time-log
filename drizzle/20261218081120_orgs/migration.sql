CREATE TABLE "invitation" (
	"id" text PRIMARY KEY,
	"organization_id" text NOT NULL,
	"email" text NOT NULL,
	"role" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"inviter_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" text PRIMARY KEY,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"logo" text,
	"created_at" timestamp NOT NULL,
	"metadata" text
);
--> statement-breakpoint
ALTER TABLE "customer" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "active_organization_id" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "platform_owner" boolean DEFAULT false;--> statement-breakpoint
CREATE INDEX "customer_organization_idx" ON "customer" ("organization_id");--> statement-breakpoint
CREATE INDEX "invitation_organizationId_idx" ON "invitation" ("organization_id");--> statement-breakpoint
CREATE INDEX "invitation_email_idx" ON "invitation" ("email");--> statement-breakpoint
CREATE INDEX "member_organizationId_idx" ON "member" ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "member_user_unique" ON "member" ("user_id");--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviter_id_user_id_fkey" FOREIGN KEY ("inviter_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;--> statement-breakpoint
-- Backfill, written by hand: until now there was one business. It becomes the org "Capace", with
-- every admin as a member (the oldest is its owner) and every customer in it. A new, empty
-- database gets no org.
INSERT INTO "organization" ("id", "name", "slug", "created_at")
SELECT gen_random_uuid()::text, 'Capace', 'capace', now()
WHERE EXISTS (SELECT 1 FROM "user" WHERE "role" = 'admin') OR EXISTS (SELECT 1 FROM "customer");--> statement-breakpoint
INSERT INTO "member" ("id", "organization_id", "user_id", "role", "created_at")
SELECT
	gen_random_uuid()::text,
	(SELECT "id" FROM "organization" WHERE "slug" = 'capace'),
	"u"."id",
	CASE WHEN row_number() OVER (ORDER BY "u"."created_at", "u"."id") = 1 THEN 'owner' ELSE 'admin' END,
	now()
FROM "user" "u"
WHERE "u"."role" = 'admin' AND EXISTS (SELECT 1 FROM "organization" WHERE "slug" = 'capace');--> statement-breakpoint
UPDATE "customer" SET "organization_id" = (SELECT "id" FROM "organization" WHERE "slug" = 'capace')
WHERE "organization_id" IS NULL;
