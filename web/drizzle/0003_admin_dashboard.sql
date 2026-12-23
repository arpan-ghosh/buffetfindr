CREATE TABLE "admin_login_attempts" (
	"key" text PRIMARY KEY NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"window_start" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analytics_daily" (
	"day" date NOT NULL,
	"event" text NOT NULL,
	"place_id" text DEFAULT '' NOT NULL,
	"region" text DEFAULT '' NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "analytics_daily_pk" PRIMARY KEY("day","event","place_id","region")
);
--> statement-breakpoint
CREATE TABLE "contact_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"restaurant" text NOT NULL,
	"city" text NOT NULL,
	"person" text,
	"email" text NOT NULL,
	"buffet" text,
	"message" text,
	"status" text DEFAULT 'new' NOT NULL,
	"email_status" text DEFAULT 'not_configured' NOT NULL,
	"admin_notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_terms_daily" (
	"day" date NOT NULL,
	"term" text NOT NULL,
	"searches" integer DEFAULT 0 NOT NULL,
	"zero_results" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "search_terms_daily_pk" PRIMARY KEY("day","term")
);
--> statement-breakpoint
CREATE INDEX "idx_contact_messages_created" ON "contact_messages" USING btree ("created_at");