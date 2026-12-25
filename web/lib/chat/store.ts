// The chat's side of the database (Neon): the knowledge store, the answer cache and the
// spending counters. Server only.
//
// DATA RULE: the chat tables hold only the place_id from Google, text read from the
// restaurant's own website (or a search provider whose terms allow keeping it), and
// answers written from that text alone. Never write Google Places content (name, address,
// hours, rating, reviews …) into them: Google's terms do not allow storing it.
import { neon } from "@neondatabase/serverless";
import { ANSWER_CACHE_DAYS } from "./config";
import type { ChatSource, Fact, Listing, Page, SourceType } from "./types";

export interface Bucket {
  /** e.g. "model:day:2026-12-25" */
  id: string;
  max: number;
  keepDays: number;
}

export interface Store {
  getListing(placeId: string): Promise<Listing | null>;
  /** Listings whose name or address matches any of the ILIKE patterns, best first. */
  findListings(patterns: string[], limit: number): Promise<Listing[]>;
  getFacts(placeId: string): Promise<Fact[]>;
  /** Website pages replace the restaurant's earlier website pages; search hits add to them. */
  saveFacts(placeId: string, type: SourceType, pages: Page[], days: number): Promise<void>;
  /** True for exactly one caller until the hold runs out. */
  claimLookup(placeId: string, kind: SourceType, key: string, holdHours: number): Promise<boolean>;
  /** The fetch is over. With `days`, nobody needs to fetch again for that long. */
  finishLookup(placeId: string, kind: SourceType, key: string, days?: number): Promise<void>;
  /** True while another request's fetch is still running. */
  lookupBusy(placeId: string, kind: SourceType, key: string): Promise<boolean>;
  releaseLookup(placeId: string, kind: SourceType, key: string): Promise<void>;
  /** Adds one to every bucket, or to none if any of them is full. */
  takeBudget(buckets: Bucket[]): Promise<boolean>;
  getAnswer(placeId: string, questionKey: string): Promise<{ answer: string; sources: ChatSource[] } | null>;
  saveAnswer(placeId: string, questionKey: string, answer: string, sources: ChatSource[], notAfter: string): Promise<void>;
}

/** Serialises budget claims (analyze-schedule uses 742_100_150). */
const BUDGET_LOCK_KEY = 742_100_151;

const LISTING_COLUMNS =
  "place_id, name, address, state, phone, website, rating, review_count, price_level, " +
  "business_status, hours, buffet_schedule, is_buffet, buffet_confidence";

const iso = (value: unknown) => new Date(value as string | Date).toISOString();

export function neonStore(databaseUrl: string): Store {
  const sql = neon(databaseUrl);
  // Every query must reach the database: a cached count or claim would not cap anything.
  const run = async (text: string, values: unknown[] = []) =>
    (await sql(text, values, { fetchOptions: { cache: "no-store" } })) as Record<string, unknown>[];
  const together = async (statements: [string, unknown[]][]) =>
    (await sql.transaction(
      statements.map(([text, values]) => sql(text, values)),
      // takeBudget counts after taking its lock, so each statement must see what others committed.
      { isolationLevel: "ReadCommitted", fetchOptions: { cache: "no-store" } },
    )) as Record<string, unknown>[][];

  return {
    async getListing(placeId) {
      const rows = await run(
        `SELECT ${LISTING_COLUMNS} FROM restaurants WHERE place_id = $1 AND active IS NOT FALSE LIMIT 1`,
        [placeId],
      );
      return (rows[0] as unknown as Listing) ?? null;
    },

    async findListings(patterns, limit) {
      if (!patterns.length) return [];
      const rows = await run(
        `SELECT ${LISTING_COLUMNS} FROM restaurants
          WHERE is_buffet = true AND active IS NOT FALSE
            AND (name ILIKE ANY($1::text[]) OR address ILIKE ANY($1::text[]))
          ORDER BY (SELECT count(*) FROM unnest($1::text[]) AS t(p)
                     WHERE restaurants.name ILIKE t.p OR restaurants.address ILIKE t.p) DESC,
                   buffet_score DESC, id
          LIMIT $2`,
        [patterns, limit],
      );
      return rows as unknown as Listing[];
    },

    async getFacts(placeId) {
      const rows = await run(
        `SELECT source_type, source_url, title, content, fetched_at, expires_at
           FROM restaurant_facts
          WHERE place_id = $1 AND expires_at > now()
          ORDER BY source_type DESC, fetched_at DESC, id
          LIMIT 6`,
        [placeId],
      );
      return rows.map(r => ({
        source_type: r.source_type as SourceType,
        url: r.source_url as string,
        title: (r.title as string) ?? "",
        content: r.content as string,
        fetched_at: iso(r.fetched_at),
        expires_at: iso(r.expires_at),
      }));
    },

    async saveFacts(placeId, type, pages, days) {
      // One row per URL, even if a site redirects two links to the same page.
      const unique = [...new Map(pages.map(p => [p.url, p])).values()];
      await together([
        ["DELETE FROM restaurant_facts WHERE expires_at <= now()", []],
        [
          `DELETE FROM restaurant_facts
            WHERE place_id = $1 AND (source_url = ANY($2::text[]) OR ($3 = 'website' AND source_type = 'website'))`,
          [placeId, unique.map(p => p.url), type],
        ],
        [
          `INSERT INTO restaurant_facts (place_id, source_type, source_url, title, content, expires_at)
           SELECT $1, $2, p.url, p.title, p.content, now() + make_interval(days => $4::int)
             FROM jsonb_to_recordset($3::jsonb) AS p(url text, title text, content text)`,
          [placeId, type, JSON.stringify(unique), days],
        ],
        // Answers written from the older text may no longer be true.
        ["DELETE FROM chat_answers WHERE place_id = $1 OR expires_at <= now()", [placeId]],
      ]);
    },

    async claimLookup(placeId, kind, key, holdHours) {
      const rows = await run(
        `INSERT INTO restaurant_lookups AS l (place_id, kind, lookup_key, retry_after, busy_until)
         VALUES ($1, $2, $3, now() + make_interval(hours => $4::int), now() + interval '20 seconds')
         ON CONFLICT (place_id, kind, lookup_key)
         DO UPDATE SET retry_after = excluded.retry_after, busy_until = excluded.busy_until
           WHERE l.retry_after <= now()
         RETURNING place_id`,
        [placeId, kind, key, holdHours],
      );
      return rows.length > 0;
    },

    async finishLookup(placeId, kind, key, days) {
      await run(
        `UPDATE restaurant_lookups
            SET busy_until = now(),
                retry_after = coalesce(now() + make_interval(days => $4::int), retry_after)
          WHERE place_id = $1 AND kind = $2 AND lookup_key = $3`,
        [placeId, kind, key, days ?? null],
      );
    },

    async lookupBusy(placeId, kind, key) {
      const rows = await run(
        "SELECT 1 FROM restaurant_lookups WHERE place_id = $1 AND kind = $2 AND lookup_key = $3 AND busy_until > now()",
        [placeId, kind, key],
      );
      return rows.length > 0;
    },

    async releaseLookup(placeId, kind, key) {
      await run("DELETE FROM restaurant_lookups WHERE place_id = $1 AND kind = $2 AND lookup_key = $3", [
        placeId,
        kind,
        key,
      ]);
    },

    async takeBudget(buckets) {
      const results = await together([
        ["SELECT pg_advisory_xact_lock($1)", [BUDGET_LOCK_KEY]],
        ["DELETE FROM chat_usage WHERE expires_at <= now()", []],
        [
          `WITH wanted AS (
             SELECT * FROM jsonb_to_recordset($1::jsonb) AS w(id text, max int, "keepDays" int)
           ), added AS (
             INSERT INTO chat_usage AS u (id, calls, expires_at)
             SELECT id, 1, now() + make_interval(days => "keepDays") FROM wanted
              WHERE NOT EXISTS (
                SELECT 1 FROM wanted w LEFT JOIN chat_usage c ON c.id = w.id
                 WHERE coalesce(c.calls, 0) >= w.max)
             ON CONFLICT (id) DO UPDATE SET calls = u.calls + 1
             RETURNING id
           )
           SELECT count(*)::int AS added FROM added`,
          [JSON.stringify(buckets)],
        ],
      ]);
      return results[2]?.[0]?.added === buckets.length;
    },

    async getAnswer(placeId, questionKey) {
      const rows = await run(
        "SELECT answer, sources FROM chat_answers WHERE place_id = $1 AND question_key = $2 AND expires_at > now()",
        [placeId, questionKey],
      );
      return rows[0] ? { answer: rows[0].answer as string, sources: (rows[0].sources as ChatSource[]) ?? [] } : null;
    },

    async saveAnswer(placeId, questionKey, answer, sources, notAfter) {
      await run(
        `INSERT INTO chat_answers (place_id, question_key, answer, sources, expires_at)
         VALUES ($1, $2, $3, $4::jsonb, least(now() + make_interval(days => $5::int), $6::timestamptz))
         ON CONFLICT (place_id, question_key)
         DO UPDATE SET answer = excluded.answer, sources = excluded.sources, expires_at = excluded.expires_at`,
        [placeId, questionKey, answer, JSON.stringify(sources), ANSWER_CACHE_DAYS, notAfter],
      );
    },
  };
}
