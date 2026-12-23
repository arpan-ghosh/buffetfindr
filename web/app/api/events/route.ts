import { NextRequest } from "next/server";
import { isSameOrigin } from "@/lib/admin-auth";
import { getSql } from "@/lib/db";
import { INTERNAL_COOKIE } from "@/lib/internal";
import { REGION_DEFS } from "@/lib/regions";
import { deleteExpired } from "@/lib/retention";
import { cleanBatch, looksLikeBot } from "@/lib/site-events";

const MAX_BODY = 16_000;

// Best effort against a script inflating the numbers: each server instance counts separately,
// in memory only. The address is never stored or logged.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 60;
let windowStart = 0;
const hits = new Map<string, number>();

function tooMany(ip: string): boolean {
  const now = Date.now();
  if (now - windowStart > WINDOW_MS || hits.size > 5000) { hits.clear(); windowStart = now; }
  const n = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, n);
  return n > MAX_PER_WINDOW;
}

/** Always answers 204: the visitor's browser has nothing to do about a count that wasn't kept. */
export async function POST(req: NextRequest) {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (req.cookies.get(INTERNAL_COOKIE)?.value === "1") return done; // the owner's own browser
  if (!isSameOrigin(req) || looksLikeBot(req.headers.get("user-agent"))) return done;
  if (tooMany(req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown")) return done;

  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return done;
  let body: unknown;
  try { body = JSON.parse(text); } catch { return done; }

  const { events, searches } = cleanBatch(body, key => Object.hasOwn(REGION_DEFS, key));
  const sql = getSql();
  if (!sql || (!events.length && !searches.length)) return done;

  try {
    // Sorted, so two visits saved at once lock rows in the same order.
    await sql.transaction([
      sql`
        INSERT INTO analytics_daily (day, event, place_id, region, count)
        SELECT (now() AT TIME ZONE 'America/New_York')::date, e.event, e.place, e.region, count(*)::int
        FROM unnest(
          ${events.map(e => e.event)}::text[], ${events.map(e => e.place ?? "")}::text[], ${events.map(e => e.region ?? "")}::text[]
        ) AS e(event, place, region)
        WHERE e.place = '' OR EXISTS (SELECT 1 FROM restaurants r WHERE r.place_id = e.place)
        GROUP BY e.event, e.place, e.region
        ORDER BY e.event, e.place, e.region
        ON CONFLICT (day, event, place_id, region) DO UPDATE SET count = analytics_daily.count + excluded.count
      `,
      sql`
        INSERT INTO search_terms_daily (day, term, searches, zero_results)
        SELECT (now() AT TIME ZONE 'America/New_York')::date, s.term, count(*)::int, count(*) FILTER (WHERE s.zero)::int
        FROM unnest(${searches.map(s => s.term)}::text[], ${searches.map(s => s.zero)}::boolean[]) AS s(term, zero)
        GROUP BY s.term
        ORDER BY s.term
        ON CONFLICT (day, term) DO UPDATE
        SET searches = search_terms_daily.searches + excluded.searches,
            zero_results = search_terms_daily.zero_results + excluded.zero_results
      `,
      ...deleteExpired(sql),
    ]);
  } catch (err) {
    console.error("[events] not saved:", err instanceof Error ? err.message : err);
  }
  return done;
}
