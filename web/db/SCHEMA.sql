-- ============================================================
-- Indian Buffet Finder — Database Schema Reference
-- Dialect: PostgreSQL (Neon)
-- ORM: Drizzle ORM  →  db/schema.ts
-- ============================================================

CREATE TABLE restaurants (

  -- Identity
  id               SERIAL          PRIMARY KEY,
  place_id         TEXT            UNIQUE NOT NULL,   -- Google Places place_id (stable identifier)

  -- Basic info
  name             TEXT            NOT NULL,
  address          TEXT,                              -- Full formatted address from Google
  state            TEXT,                              -- 'MD' | 'VA' | 'DC'
  lat              REAL,                              -- Latitude  (WGS84)
  lng              REAL,                              -- Longitude (WGS84)
  phone            TEXT,                              -- National format e.g. "(301) 555-0123"
  website          TEXT,

  -- Google ratings
  rating           REAL,                              -- 1.0 – 5.0
  review_count     INTEGER,
  price_level      TEXT,                              -- Google enum e.g. "PRICE_LEVEL_MODERATE"

  -- Operational status
  business_status  TEXT,                              -- 'OPERATIONAL' | 'CLOSED_TEMPORARILY' | 'CLOSED_PERMANENTLY'

  -- Hours (from Google Places regularOpeningHours)
  hours            JSONB,                             -- string[]  e.g. ["Monday: 11:00 AM – 10:00 PM", ...]
  hours_periods    JSONB,                             -- Raw periods array for programmatic open/closed checks

  -- Photos
  photo_refs       JSONB,                             -- string[]  Google Places photo name refs (up to 5)
                                                      -- Resolve to URL: https://places.googleapis.com/v1/{ref}/media?maxWidthPx=800&key=...

  -- Google place types
  types            JSONB,                             -- string[]  e.g. ["restaurant", "food", "point_of_interest"]

  -- Buffet detection (from scraper)
  buffet_score     INTEGER         DEFAULT 0,         -- 0–100 confidence score
                                                      --   100 = name + reviews + website + query match
                                                      --    60 = HIGH threshold
                                                      --    30 = MEDIUM threshold (minimum shown in app)
  buffet_confidence TEXT,                             -- 'HIGH' | 'MEDIUM' | 'LOW'
  buffet_evidence  JSONB,                             -- string[]  human-readable evidence list
                                                      --   e.g. ["buffet mentioned in 3/5 reviews",
                                                      --         "buffet on website: lunch buffet",
                                                      --         "matched 'Indian buffet' search query"]
  is_buffet        BOOLEAN         DEFAULT TRUE,      -- buffet_score >= 30

  -- Manual curation flags
  verified         BOOLEAN         DEFAULT FALSE,     -- manually confirmed by a human
  active           BOOLEAN         DEFAULT TRUE,      -- set FALSE to soft-delete without losing data

  -- Buffet schedule (AI classification, or set from the admin page)
  buffet_schedule  TEXT,                              -- 'BOTH' | 'WEEKEND_ONLY' | 'WEEKDAY_ONLY' | 'DISCONTINUED' | 'UNKNOWN'
  buffet_schedule_fetched_at TIMESTAMPTZ,

  -- Corrections from the restaurant (admin page, "Listings" tab)
  -- This table is public: the API returns whole rows. Contact details, prices and notes
  -- go in restaurant_corrections, never here.
  buffet_days      JSONB,                             -- string[]  e.g. ["Friday", "Saturday", "Sunday"]
  buffet_hours     TEXT,                              -- e.g. "11:30 AM – 3 PM"
  owner_confirmed_at TIMESTAMPTZ,                     -- when the restaurant confirmed its buffet days/hours
  owner_locked     TEXT[]          NOT NULL DEFAULT '{}', -- fields db:seed and schedule analysis must not overwrite
                                                      --   'is_buffet' also protects score and confidence

  -- Timestamps
  scraped_at       TIMESTAMPTZ,                       -- when Google Places was queried
  created_at       TIMESTAMPTZ     DEFAULT NOW(),
  updated_at       TIMESTAMPTZ     DEFAULT NOW()

);

-- PRIVATE: audit log of admin edits, plus what owners told us. No public route reads it.
CREATE TABLE restaurant_corrections (
  id               SERIAL          PRIMARY KEY,
  place_id         TEXT            NOT NULL,
  old_values       JSONB           NOT NULL,          -- only the columns that changed
  new_values       JSONB           NOT NULL,
  buffet_price     TEXT,                              -- kept on file, not displayed
  contact_name     TEXT,
  contact_email    TEXT,
  contact_phone    TEXT,
  source           TEXT,                              -- 'phone' | 'email' | 'in_person' | 'website' | 'other' | 'moderation'
  notes            TEXT,
  created_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_corrections_place_id ON restaurant_corrections (place_id);

-- ── PRIVATE: messages from the "Claim or correct my listing" form ──────────────

CREATE TABLE contact_messages (
  id               TEXT            PRIMARY KEY,       -- UUID
  restaurant       TEXT            NOT NULL,
  city             TEXT            NOT NULL,
  person           TEXT,
  email            TEXT            NOT NULL,
  buffet           TEXT,
  message          TEXT,
  status           TEXT            NOT NULL DEFAULT 'new',             -- 'new' | 'in_progress' | 'done' | 'spam'
  email_status     TEXT            NOT NULL DEFAULT 'not_configured',  -- 'not_configured' | 'sent' | 'failed'
  admin_notes      TEXT,
  created_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_contact_messages_created ON contact_messages (created_at);

-- ── Usage totals for the admin dashboard: counts only, nothing about visitors ──

CREATE TABLE analytics_daily (
  day              DATE            NOT NULL,          -- US Eastern
  event            TEXT            NOT NULL,          -- web/lib/site-events.ts
  place_id         TEXT            NOT NULL DEFAULT '',
  region           TEXT            NOT NULL DEFAULT '',
  count            INTEGER         NOT NULL DEFAULT 0,
  CONSTRAINT analytics_daily_pk PRIMARY KEY (day, event, place_id, region)
);

CREATE TABLE search_terms_daily (                     -- rows are deleted after 90 days
  day              DATE            NOT NULL,
  term             TEXT            NOT NULL,
  searches         INTEGER         NOT NULL DEFAULT 0,
  zero_results     INTEGER         NOT NULL DEFAULT 0,
  CONSTRAINT search_terms_daily_pk PRIMARY KEY (day, term)
);

-- ── Admin sign-in throttle (rows are deleted after 15 minutes) ────────────────

CREATE TABLE admin_login_attempts (
  key              TEXT            PRIMARY KEY,       -- keyed hash of the network address
  attempts         INTEGER         NOT NULL DEFAULT 0,
  window_start     TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- ── Indexes ───────────────────────────────────────────────────────────────────

CREATE INDEX idx_restaurants_state        ON restaurants (state);
CREATE INDEX idx_restaurants_lat_lng      ON restaurants (lat, lng);
CREATE INDEX idx_restaurants_buffet_score ON restaurants (buffet_score DESC);

-- ── Buffet score rubric ───────────────────────────────────────────────────────
--
--  +50  "buffet" appears in the restaurant name
--  +40  buffet mentioned in 3+ of the top 5 Google reviews
--  +25  buffet mentioned in 2 reviews
--  +15  buffet mentioned in 1 review
--  +30  buffet keyword found on restaurant's own website
--  +20  restaurant matched the "Indian buffet" search query directly
--  +15  Google's editorial summary mentions buffet
--  -20  negative signals found ("no buffet", "stopped doing buffet", etc.)
--
--  Score >= 60  →  HIGH confidence   (safe to show without manual check)
--  Score 30–59  →  MEDIUM confidence (phone call recommended before launch)
--  Score <  30  →  excluded from app

-- ── JSONB field shapes ────────────────────────────────────────────────────────
--
--  hours (string[]):
--    ["Monday: 11:00 AM – 3:00 PM, 5:00 PM – 10:00 PM",
--     "Tuesday: 11:00 AM – 10:00 PM", ...]
--
--  hours_periods (object[]):
--    [{ "open": { "day": 1, "hour": 11, "minute": 0 },
--       "close": { "day": 1, "hour": 22, "minute": 0 } }, ...]
--
--  photo_refs (string[]):
--    ["places/ChIJabc.../photos/AXCi2Q...",
--     "places/ChIJabc.../photos/BYDj3R..."]
--    → fetch image: GET https://places.googleapis.com/v1/{ref}/media?maxWidthPx=800&key=KEY
--
--  buffet_evidence (string[]):
--    ["buffet mentioned in 4/5 reviews",
--     "buffet on website: buffet, lunch buffet",
--     "matched 'Indian buffet' search query"]
--
--  types (string[]):
--    ["restaurant", "food", "point_of_interest", "establishment"]

-- ── Sponsored spots (private; /api/sponsored shows only the running ones) ─────
--
--  sponsorships: id, place_id, region (key in lib/regions.ts), starts_at, ends_at.
--  Ending one early moves ends_at to now. Rows are kept as history.

-- ── Chat tables (drizzle/0005_chat.sql) ───────────────────────────────────────
--
-- Only place_id comes from Google here. Never add Google Places content (name,
-- address, hours, rating, reviews) to these tables: its terms do not allow storing it.
--
--  restaurant_facts    text read from a restaurant's own website, with source_url,
--                      fetched_at and expires_at (14 days); expired rows are deleted
--  restaurant_lookups  one fetch attempt per restaurant (or search query) until retry_after
--  chat_answers        answers written from web text alone, keyed by a hash of the question
--  chat_usage          spending counters per day, month and visitor
