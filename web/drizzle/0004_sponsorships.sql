CREATE TABLE "sponsorships" (
	"id" serial PRIMARY KEY NOT NULL,
	"place_id" text NOT NULL,
	"region" text NOT NULL,
	"starts_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ends_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_sponsorships_ends" ON "sponsorships" USING btree ("ends_at");