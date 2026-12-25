// Sponsored spots: which are running, and where they go in a list. A spot changes only a
// restaurant's position, and only where the card says "Sponsored".

export const SPONSOR_DAYS = 60;
/** "Only a few spots in each metro area" (app/for-restaurants/page.tsx). */
export const MAX_PER_REGION = 3;
/** On the "All" map, spots show only when it's zoomed in to about one metro (degrees of latitude). */
export const MAX_SPAN = 3;

export interface Sponsor { place_id: string; region: string; ends_at: string }

const DAY_MS = 86_400_000;

/** Running spots, in an order that changes daily so none is always first. The answer from the
 *  server may have been cached before a spot ended, so the end date is checked here too. */
export function runningSponsors(sponsors: Sponsor[], now = Date.now()): Sponsor[] {
  const live = sponsors.filter(s => Date.parse(s.ends_at) > now);
  const shift = live.length ? Math.floor(now / DAY_MS) % live.length : 0;
  return [...live.slice(shift), ...live.slice(0, shift)];
}

/**
 * Moves sponsors that are already in `rows` to the front, so a spot never gets past the
 * visitor's filters. `region` limits it to that metro's spots; null allows any.
 */
export function pinSponsors<T extends { place_id: string }>(rows: T[], sponsors: Sponsor[], region: string | null) {
  const byId = new Map(rows.map(r => [r.place_id, r]));
  const top = sponsors
    .filter(s => region === null || s.region === region)
    .flatMap(s => byId.get(s.place_id) ?? [])
    .slice(0, MAX_PER_REGION);
  const pinned = new Set(top.map(r => r.place_id));
  return { rows: pinned.size ? [...top, ...rows.filter(r => !pinned.has(r.place_id))] : rows, pinned };
}
