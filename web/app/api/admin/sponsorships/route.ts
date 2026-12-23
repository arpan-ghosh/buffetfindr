import { NextRequest } from "next/server";
import { adminJson, withAdmin } from "@/lib/admin-api";
import { PLACE_ID_RE } from "@/lib/analyze-schedule";
import { purgeSponsored } from "@/lib/purge";
import { regionFor } from "@/lib/regions";
import { MAX_PER_REGION, SPONSOR_DAYS } from "@/lib/sponsored";

// GET                 every spot, running first, with what visitors did while it ran
// POST  { place_id }  starts a free spot of SPONSOR_DAYS days
// PATCH { id }        ends one now

const CACHE_WARNING = "Saved, but the site's cache wasn't refreshed. It can take up to a day to show.";

export async function GET(req: NextRequest) {
  return withAdmin(req, async sql => {
    const spots = await sql`
      SELECT s.id, s.place_id, s.region, s.starts_at, s.ends_at, s.ends_at > now() AS running, r.name, r.address,
             COALESCE(a.views, 0)::int AS views, COALESCE(a.clicks, 0)::int AS clicks
      FROM sponsorships s
      LEFT JOIN restaurants r USING (place_id)
      LEFT JOIN LATERAL (
        SELECT sum(count) FILTER (WHERE event = 'listing_view') AS views,
               sum(count) FILTER (WHERE event IN ('click_directions', 'click_phone', 'click_website')) AS clicks
        FROM analytics_daily d
        WHERE d.place_id = s.place_id
          AND d.day BETWEEN (s.starts_at AT TIME ZONE 'America/New_York')::date AND (s.ends_at AT TIME ZONE 'America/New_York')::date
      ) a ON true
      ORDER BY running DESC, s.ends_at DESC, s.id DESC
      LIMIT 100
    `;
    return adminJson({ spots });
  });
}

export async function POST(req: NextRequest) {
  return withAdmin(req, async sql => {
    const body = await req.json().catch(() => null) as { place_id?: unknown } | null;
    const placeId = typeof body?.place_id === "string" ? body.place_id : "";
    if (!PLACE_ID_RE.test(placeId)) return adminJson({ error: "Valid place_id required." }, 400);

    const [row] = await sql`
      SELECT state, lat, lng, is_buffet, buffet_schedule FROM restaurants WHERE place_id = ${placeId}
    ` as { state: string; lat: number; lng: number; is_buffet: boolean | null; buffet_schedule: string | null }[];
    if (!row) return adminJson({ error: "Restaurant not found." }, 404);
    if (!row.is_buffet || row.buffet_schedule === "DISCONTINUED")
      return adminJson({ error: "Only a restaurant listed with a running buffet can have a spot." }, 400);
    const region = regionFor(row);
    if (!region) return adminJson({ error: "This restaurant isn't in one of our metro areas." }, 400);

    // Checked and saved in one statement; the lock stops two quick taps from both getting in.
    const [, started] = await sql.transaction([
      sql`SELECT pg_advisory_xact_lock(hashtext('sponsorships'))`,
      sql`
        INSERT INTO sponsorships (place_id, region, ends_at)
        SELECT ${placeId}, ${region}, now() + make_interval(days => ${SPONSOR_DAYS}::int)
        WHERE NOT EXISTS (SELECT 1 FROM sponsorships WHERE place_id = ${placeId} AND ends_at > now())
          AND (SELECT count(*) FROM sponsorships WHERE region = ${region} AND ends_at > now()) < ${MAX_PER_REGION}::int
        RETURNING id
      `,
    ]);
    if (!started.length)
      return adminJson({ error: `Not started: it already has a spot, or all ${MAX_PER_REGION} spots in this metro are taken.` }, 409);
    return adminJson({ ok: true, ...((await purgeSponsored()) ? {} : { warning: CACHE_WARNING }) });
  });
}

export async function PATCH(req: NextRequest) {
  return withAdmin(req, async sql => {
    const body = await req.json().catch(() => null) as { id?: unknown } | null;
    if (!Number.isSafeInteger(body?.id)) return adminJson({ error: "Valid id required." }, 400);
    const ended = await sql`
      UPDATE sponsorships SET ends_at = now() WHERE id = ${body!.id as number} AND ends_at > now() RETURNING id
    `;
    if (!ended.length) return adminJson({ error: "That spot has already ended." }, 404);
    return adminJson({ ok: true, ...((await purgeSponsored()) ? {} : { warning: CACHE_WARNING }) });
  });
}
