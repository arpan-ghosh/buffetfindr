import { NextRequest } from "next/server";
import { adminJson, periodDays, withAdmin } from "@/lib/admin-api";
import { regionFor } from "@/lib/regions";
import { MIN_TERM_SEARCHES, SEARCH_RETENTION_DAYS } from "@/lib/site-events";

interface PlaceRow {
  place_id: string; name: string | null; address: string | null; state: string | null; lat: number | null; lng: number | null;
  views: number; directions: number; phone: number; website: number;
}

const TOP = 25;

export const GET = (req: NextRequest) => withAdmin(req, async sql => {
  const days = periodDays(req);
  const [daily, places, regions, terms, hidden, since] = await Promise.all([
    sql`
      SELECT d.day::date::text AS day,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'page_view'), 0)::int AS page_views,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'listing_view'), 0)::int AS listing_views,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'click_directions'), 0)::int AS directions,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'click_phone'), 0)::int AS phone,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'click_website'), 0)::int AS website,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'search'), 0)::int AS searches,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'search_zero'), 0)::int AS zero_searches
      FROM generate_series(
        (now() AT TIME ZONE 'America/New_York')::date - ${days - 1}::int, (now() AT TIME ZONE 'America/New_York')::date, interval '1 day'
      ) AS d(day)
      LEFT JOIN analytics_daily a ON a.day = d.day::date
      GROUP BY d.day ORDER BY d.day
    `,
    sql`
      SELECT a.place_id, r.name, r.address, r.state, r.lat, r.lng,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'listing_view'), 0)::int AS views,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'click_directions'), 0)::int AS directions,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'click_phone'), 0)::int AS phone,
             COALESCE(sum(a.count) FILTER (WHERE a.event = 'click_website'), 0)::int AS website
      FROM analytics_daily a LEFT JOIN restaurants r ON r.place_id = a.place_id
      WHERE a.place_id <> '' AND a.day > (now() AT TIME ZONE 'America/New_York')::date - ${days}::int
      GROUP BY a.place_id, r.id
      ORDER BY sum(a.count) DESC, a.place_id
    `,
    sql`
      SELECT region, sum(count)::int AS views FROM analytics_daily
      WHERE event = 'region_view' AND day > (now() AT TIME ZONE 'America/New_York')::date - ${days}::int
      GROUP BY region
    `,
    sql`
      SELECT term, sum(searches)::int AS searches, sum(zero_results)::int AS zero_results
      FROM search_terms_daily
      WHERE day > (now() AT TIME ZONE 'America/New_York')::date - ${Math.min(days, SEARCH_RETENTION_DAYS)}::int
      GROUP BY term HAVING sum(searches) >= ${MIN_TERM_SEARCHES}
      ORDER BY searches DESC, term LIMIT 100
    `,
    sql`
      SELECT count(*)::int AS n FROM (
        SELECT term FROM search_terms_daily
        WHERE day > (now() AT TIME ZONE 'America/New_York')::date - ${Math.min(days, SEARCH_RETENTION_DAYS)}::int
        GROUP BY term HAVING sum(searches) < ${MIN_TERM_SEARCHES}
      ) t
    `,
    sql`SELECT min(day)::text AS first_day FROM analytics_daily`,
  ]);

  const metros = new Map<string, { region: string; metro_views: number; listing_views: number; clicks: number }>();
  const metro = (region: string) => {
    if (!metros.has(region)) metros.set(region, { region, metro_views: 0, listing_views: 0, clicks: 0 });
    return metros.get(region)!;
  };
  for (const r of regions) metro(r.region).metro_views += r.views;
  for (const p of places as PlaceRow[]) {
    const region = regionFor(p);
    if (!region) continue;
    metro(region).listing_views += p.views;
    metro(region).clicks += p.directions + p.phone + p.website;
  }

  return adminJson({
    days,
    firstDay: since[0].first_day,
    daily,
    places: (places as PlaceRow[]).slice(0, TOP).map(({ lat: _lat, lng: _lng, ...p }) => p),
    metros: [...metros.values()]
      .sort((a, b) => b.metro_views + b.listing_views + b.clicks - (a.metro_views + a.listing_views + a.clicks))
      .slice(0, TOP),
    terms,
    hiddenTerms: hidden[0].n,
    minTermSearches: MIN_TERM_SEARCHES,
    retentionDays: SEARCH_RETENTION_DAYS,
  });
});
