import { pgTable, serial, text, real, integer, boolean, jsonb, timestamp, index, smallint, primaryKey } from "drizzle-orm/pg-core";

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
