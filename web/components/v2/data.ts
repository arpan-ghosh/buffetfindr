// Server-side reads for the v2 pages: the same queries and fallback as the current pages.
import { neon } from "@neondatabase/serverless";
import { keepBriefly } from "@/lib/cache";
import { ALL_REGION_FILES, REGION_DEFS, REGION_KEYS, inRegion } from "@/lib/regions";
import { REGION_GROUPS, REGION_META } from "@/lib/region-meta";
import { snapshotBuffets } from "@/lib/snapshot";
import type { Restaurant, RestaurantSummary } from "@/lib/types";
import type { Metro } from "./ui";

async function usingSnapshot(err: unknown) {
  // Without a database address (local development) this is expected, not a failure.
  if (process.env.DATABASE_URL) console.error("[v2] DB failed, using JSON snapshot:", err instanceof Error ? err.message : err);
  await keepBriefly();
}

export async function getPlace(id: string): Promise<Restaurant | null> {
  try {
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`SELECT * FROM restaurants WHERE place_id = ${id} AND is_buffet = true LIMIT 1`;
    if (!rows[0]) return null;
    delete rows[0].owner_locked; // admin bookkeeping: this row is sent to the browser
    return JSON.parse(JSON.stringify(rows[0])) as Restaurant; // dates become strings, as in the API
  } catch (err) {
    await usingSnapshot(err);
    return snapshotBuffets(ALL_REGION_FILES).find(r => r.place_id === id) ?? null;
  }
}

export async function getMetro(region: string): Promise<RestaurantSummary[]> {
  let rows: Restaurant[];
  try {
    const sql = neon(process.env.DATABASE_URL!);
    rows = (await sql`
      SELECT place_id, name, address, state, lat, lng, rating, review_count, hours,
             CASE WHEN jsonb_typeof(photo_refs) = 'array' AND jsonb_array_length(photo_refs) > 0
                  THEN jsonb_build_array(photo_refs -> 0) ELSE '[]'::jsonb END AS photo_refs,
             buffet_score, buffet_confidence, is_buffet, buffet_schedule
      FROM restaurants
      WHERE is_buffet = true AND state = ANY(${REGION_DEFS[region].states}::text[])
      ORDER BY buffet_score DESC, id
    `) as unknown as Restaurant[];
  } catch (err) {
    await usingSnapshot(err);
    rows = snapshotBuffets(REGION_DEFS[region].files).sort((a, b) => b.buffet_score - a.buffet_score);
  }
  return rows.filter(r => inRegion(r, region)).map(r => ({
    place_id: r.place_id, name: r.name, address: r.address ?? "", state: r.state ?? "", lat: r.lat, lng: r.lng,
    rating: r.rating, review_count: r.review_count, hours: Array.isArray(r.hours) ? r.hours : [],
    photo_refs: Array.isArray(r.photo_refs) ? r.photo_refs.slice(0, 1) : [],
    buffet_score: r.buffet_score, buffet_confidence: r.buffet_confidence, is_buffet: r.is_buffet, buffet_schedule: r.buffet_schedule ?? null,
  }));
}

/** Every metro with its number of buffets and its middle, from the committed files. */
export function getMetros(): Metro[] {
  return REGION_KEYS.filter(k => REGION_META[k]).map(key => {
    const rows = snapshotBuffets(REGION_DEFS[key].files).filter(r => inRegion(r, key));
    const mid = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)] ?? 0;
    return { key, label: REGION_META[key].label, group: REGION_META[key].group, count: rows.length, lat: mid(rows.map(r => r.lat)), lng: mid(rows.map(r => r.lng)) };
  }).sort((a, b) => REGION_GROUPS.indexOf(a.group as never) - REGION_GROUPS.indexOf(b.group as never) || b.count - a.count);
}

/** "2,600+": rounded down, because the live database can differ slightly from the files. */
export const roundedTotal = (metros: Metro[]) => `${(Math.floor(metros.reduce((n, m) => n + m.count, 0) / 100) * 100).toLocaleString("en-US")}+`;
