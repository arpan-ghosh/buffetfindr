CREATE TABLE "chat_answers" (
	"place_id" text NOT NULL,
	"question_key" text NOT NULL,
	"answer" text NOT NULL,
	"sources" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_answers_place_id_question_key_pk" PRIMARY KEY("place_id","question_key")
);
--> statement-breakpoint
CREATE TABLE "chat_usage" (
	"id" text PRIMARY KEY NOT NULL,
	"calls" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "restaurant_facts" (
	"id" serial PRIMARY KEY NOT NULL,
	"place_id" text NOT NULL,
	"source_type" text NOT NULL,
	"source_url" text NOT NULL,
	"title" text,
	"content" text NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "restaurant_lookups" (
	"place_id" text NOT NULL,
	"kind" text NOT NULL,
	"lookup_key" text NOT NULL,
	"retry_after" timestamp with time zone NOT NULL,
	"busy_until" timestamp with time zone NOT NULL,
	CONSTRAINT "restaurant_lookups_place_id_kind_lookup_key_pk" PRIMARY KEY("place_id","kind","lookup_key")
);
--> statement-breakpoint
CREATE INDEX "idx_restaurant_facts_place" ON "restaurant_facts" USING btree ("place_id");--> statement-breakpoint
CREATE INDEX "idx_restaurant_facts_expires" ON "restaurant_facts" USING btree ("expires_at");