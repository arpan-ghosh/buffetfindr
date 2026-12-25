CREATE TABLE "restaurant_corrections" (
	"id" serial PRIMARY KEY NOT NULL,
	"place_id" text NOT NULL,
	"old_values" jsonb NOT NULL,
	"new_values" jsonb NOT NULL,
	"buffet_price" text,
	"contact_name" text,
	"contact_email" text,
	"contact_phone" text,
	"source" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "restaurants" ADD COLUMN "buffet_days" jsonb;--> statement-breakpoint
ALTER TABLE "restaurants" ADD COLUMN "buffet_hours" text;--> statement-breakpoint
ALTER TABLE "restaurants" ADD COLUMN "owner_confirmed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "restaurants" ADD COLUMN "owner_locked" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_corrections_place_id" ON "restaurant_corrections" USING btree ("place_id");