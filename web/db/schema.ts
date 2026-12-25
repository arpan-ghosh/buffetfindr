import { sql } from "drizzle-orm";
import { pgTable, serial, text, real, integer, boolean, jsonb, timestamp, index, smallint, date, primaryKey } from "drizzle-orm/pg-core";

export const restaurants = pgTable("restaurants", {
  id:               serial("id").primaryKey(),
  place_id:         text("place_id").unique().notNull(),
  name:             text("name").notNull(),
  address:          text("address"),
  state:            text("state"),
  lat:              real("lat"),
  lng:              real("lng"),
  phone:            text("phone"),
  website:          text("website"),
  rating:           real("rating"),
  review_count:     integer("review_count"),
  price_level:      text("price_level"),
  business_status:  text("business_status"),
  hours:            jsonb("hours").$type<string[]>(),
  hours_periods:    jsonb("hours_periods"),
  photo_refs:       jsonb("photo_refs").$type<string[]>(),
  types:            jsonb("types").$type<string[]>(),
  buffet_score:     integer("buffet_score").default(0),
  buffet_confidence: text("buffet_confidence"),
  buffet_evidence:  jsonb("buffet_evidence").$type<string[]>(),
  is_buffet:        boolean("is_buffet").default(true),
  verified:         boolean("verified").default(false),
  active:           boolean("active").default(true),
  buffet_schedule:  text("buffet_schedule"),
  buffet_schedule_fetched_at: timestamp("buffet_schedule_fetched_at", { withTimezone: true }),
  // Set from the admin page. This table is public (the API returns whole rows): contact
  // details, prices and notes belong in restaurant_corrections, never here.
  buffet_days:      jsonb("buffet_days").$type<string[]>(),
  buffet_hours:     text("buffet_hours"),
  owner_confirmed_at: timestamp("owner_confirmed_at", { withTimezone: true }),
  /** Fields that seeding and schedule analysis must not overwrite. */
  owner_locked:     text("owner_locked").array().notNull().default(sql`'{}'::text[]`),
  scraped_at:       timestamp("scraped_at", { withTimezone: true }),
  created_at:       timestamp("created_at", { withTimezone: true }).defaultNow(),
  updated_at:       timestamp("updated_at", { withTimezone: true }).defaultNow(),
}, (t) => [
  index("idx_restaurants_state").on(t.state),
  index("idx_restaurants_lat_lng").on(t.lat, t.lng),
  index("idx_restaurants_buffet_score").on(t.buffet_score),
]);

export const restaurantFeedback = pgTable("restaurant_feedback", {
  id:         serial("id").primaryKey(),
  place_id:   text("place_id").notNull(),
  vote:       text("vote").notNull(),             // "up" | "down"
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow(),
}, (t) => [
  index("idx_feedback_place_id").on(t.place_id),
]);

export const restaurantSubmissions = pgTable("restaurant_submissions", {
  id:           text("id").primaryKey(),
  name:         text("name").notNull(),
  city:         text("city").notNull(),
  state:        text("state"),
  phone:        text("phone"),
  website:      text("website"),
  notes:        text("notes"),
  status:       text("status").default("pending"),
  submitted_at: timestamp("submitted_at", { withTimezone: true }).defaultNow(),
});

/** PRIVATE: audit log of admin edits, and what owners told us. Never return it from a public route. */
export const restaurantCorrections = pgTable("restaurant_corrections", {
  id:            serial("id").primaryKey(),
  place_id:      text("place_id").notNull(),
  old_values:    jsonb("old_values").$type<Record<string, unknown>>().notNull(),
  new_values:    jsonb("new_values").$type<Record<string, unknown>>().notNull(),
  buffet_price:  text("buffet_price"),
  contact_name:  text("contact_name"),
  contact_email: text("contact_email"),
  contact_phone: text("contact_phone"),
  source:        text("source"),
  notes:         text("notes"),
  created_at:    timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_corrections_place_id").on(t.place_id),
]);

/** PRIVATE: messages from the "Claim or correct my listing" form. Never return it from a public route. */
export const contactMessages = pgTable("contact_messages", {
  id:           text("id").primaryKey(),
  restaurant:   text("restaurant").notNull(),
  city:         text("city").notNull(),
  person:       text("person"),
  email:        text("email").notNull(),
  buffet:       text("buffet"),
  message:      text("message"),
  status:       text("status").notNull().default("new"),                    // new | in_progress | done | spam
  email_status: text("email_status").notNull().default("not_configured"),   // not_configured | sent | failed
  admin_notes:  text("admin_notes"),
  created_at:   timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updated_at:   timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("idx_contact_messages_created").on(t.created_at),
]);

/** Daily totals only: nothing about who did it. Empty place_id or region = not about one. */
export const analyticsDaily = pgTable("analytics_daily", {
  day:      date("day").notNull(),                 // US Eastern
  event:    text("event").notNull(),               // see lib/site-events.ts
  place_id: text("place_id").notNull().default(""),
  region:   text("region").notNull().default(""),
  count:    integer("count").notNull().default(0),
}, (t) => [
  primaryKey({ name: "analytics_daily_pk", columns: [t.day, t.event, t.place_id, t.region] }),
]);

/** Search words per day, not linked to anyone. Deleted after 90 days (lib/site-events.ts). */
export const searchTermsDaily = pgTable("search_terms_daily", {
  day:          date("day").notNull(),
  term:         text("term").notNull(),
  searches:     integer("searches").notNull().default(0),
  zero_results: integer("zero_results").notNull().default(0),
}, (t) => [
  primaryKey({ name: "search_terms_daily_pk", columns: [t.day, t.term] }),
]);

/** Sign-in throttle. key is a keyed hash of the network address; rows go after 15 minutes. */
export const adminLoginAttempts = pgTable("admin_login_attempts", {
  key:          text("key").primaryKey(),
  attempts:     integer("attempts").notNull().default(0),
  window_start: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
});

/** PRIVATE: sponsored spots, past and present. /api/sponsored shows only which are running. */
export const sponsorships = pgTable("sponsorships", {
  id:         serial("id").primaryKey(),
  place_id:   text("place_id").notNull(),
  region:     text("region").notNull(),            // key in lib/regions.ts, set when it starts
  starts_at:  timestamp("starts_at", { withTimezone: true }).notNull().defaultNow(),
  ends_at:    timestamp("ends_at", { withTimezone: true }).notNull(), // moved up when ended early
}, (t) => [
  index("idx_sponsorships_ends").on(t.ends_at),
]);

// ── Chat ────────────────────────────────────────────────────────────────────
// Only place_id comes from Google in these tables. Do not add Google Places content
// (name, address, hours, rating, reviews): its terms do not allow storing it.

/** Text read from a restaurant's own website (or a search provider that permits keeping it). */
export const restaurantFacts = pgTable("restaurant_facts", {
  id:          serial("id").primaryKey(),
  place_id:    text("place_id").notNull(),
  source_type: text("source_type").notNull(),     // "website" | "search"
  source_url:  text("source_url").notNull(),
  title:       text("title"),
  content:     text("content").notNull(),
  fetched_at:  timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
  expires_at:  timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [
  index("idx_restaurant_facts_place").on(t.place_id),
  index("idx_restaurant_facts_expires").on(t.expires_at),
]);

/** Who may fetch next: one attempt per restaurant (and search query) until retry_after. */
export const restaurantLookups = pgTable("restaurant_lookups", {
  place_id:    text("place_id").notNull(),
  kind:        text("kind").notNull(),            // "website" | "search"
  lookup_key:  text("lookup_key").notNull(),      // "" or a hash of the search query
  retry_after: timestamp("retry_after", { withTimezone: true }).notNull(),
  busy_until:  timestamp("busy_until", { withTimezone: true }).notNull(),  // in the future while a fetch runs
}, (t) => [
  primaryKey({ columns: [t.place_id, t.kind, t.lookup_key] }),
]);

/** Answers written from web text alone, reused for the same question. */
export const chatAnswers = pgTable("chat_answers", {
  place_id:     text("place_id").notNull(),
  question_key: text("question_key").notNull(),   // hash; the question itself is not kept
  answer:       text("answer").notNull(),
  sources:      jsonb("sources").notNull(),
  expires_at:   timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.place_id, t.question_key] }),
]);

/** Spending counters, per day, month and visitor. */
export const chatUsage = pgTable("chat_usage", {
  id:         text("id").primaryKey(),            // e.g. "model:day:2026-12-25"
  calls:      integer("calls").notNull(),
  expires_at: timestamp("expires_at", { withTimezone: true }).notNull(),
});
