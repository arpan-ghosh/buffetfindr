import { REGION_DEFS, REGION_KEYS, inRegion } from "@/lib/regions";
import { snapshotBuffets } from "@/lib/snapshot";
import { cityFromAddress } from "@/lib/utils";
import type { RestaurantSummary } from "@/lib/types";

export interface SuburbGroup<T extends { address?: string | null; state?: string | null } = RestaurantSummary> {
  slug: string;
  city: string;
  state: string;
  count: number;
  items: T[];
}

/** Stable URL slug for a city/suburb name (e.g. "Ellicott City" -> "ellicott-city"). */
export function slugifyCity(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Group a region's buffets by city/suburb slug. Only returns cities with at least `minCount`
 * buffets (and valid non-numeric slugs). Sorted by count desc, then city name asc.
 */
export function groupSuburbs<T extends { address?: string | null; state?: string | null }>(
  rows: T[],
  minCount = 3,
): SuburbGroup<T>[] {
  const buckets = new Map<string, { nameCounts: Map<string, number>; stateCounts: Map<string, number>; items: T[] }>();

  for (const r of rows) {
    const city = cityFromAddress(r.address ?? "").trim();
    // Singapore is a city-state: a "Singapore" city page would repeat the region page.
    if (!city || city === "Singapore") continue;
    const slug = slugifyCity(city);
    if (!slug || /^\d+$/.test(slug)) continue;

    let b = buckets.get(slug);
    if (!b) {
      b = { nameCounts: new Map(), stateCounts: new Map(), items: [] };
      buckets.set(slug, b);
    }
    b.items.push(r);
    b.nameCounts.set(city, (b.nameCounts.get(city) ?? 0) + 1);
    const st = (r.state ?? "").trim().toUpperCase();
    if (st) b.stateCounts.set(st, (b.stateCounts.get(st) ?? 0) + 1);
  }

  const out: SuburbGroup<T>[] = [];
  for (const [slug, b] of buckets) {
    if (b.items.length < minCount) continue;
    let bestName = slug;
    let bestNameCount = 0;
    for (const [name, c] of b.nameCounts) {
      if (c > bestNameCount) { bestName = name; bestNameCount = c; }
    }
    let bestState = "";
    let bestStateCount = 0;
    for (const [st, c] of b.stateCounts) {
      if (c > bestStateCount) { bestState = st; bestStateCount = c; }
    }
    out.push({
      slug,
      city: bestName,
      state: bestState,
      count: b.items.length,
      items: b.items,
    });
  }

  return out.sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}

/** All suburb pages across all metros from the committed JSON snapshot (for sitemap.xml). */
export function allSnapshotSuburbs(minCount = 3): { region: string; slug: string; city: string; state: string; count: number }[] {
  const result: { region: string; slug: string; city: string; state: string; count: number }[] = [];
  for (const region of REGION_KEYS) {
    const def = REGION_DEFS[region];
    const rows = snapshotBuffets(def.files).filter(r => inRegion(r, region));
    for (const g of groupSuburbs(rows, minCount)) {
      result.push({ region, slug: g.slug, city: g.city, state: g.state, count: g.count });
    }
  }
  return result;
}
