// First-party usage counts for the admin dashboard, shared by the browser and /api/events.
// Only daily totals are stored, never anything about who the visitor is. If you count
// something new, the privacy page must say so.

/** What each event may carry: a restaurant, a metro, or nothing. */
export const SITE_EVENTS = {
  page_view: "none",
  listing_view: "place", // restaurant page, or its panel on the home page
  region_view: "region", // metro page, or the metro picked on the home page
  click_directions: "place",
  click_phone: "place",
  click_website: "place",
  search: "none",
  search_zero: "none",
} as const;
export type SiteEvent = keyof typeof SITE_EVENTS;

export interface EventItem { event: SiteEvent; place?: string; region?: string }
export interface SearchItem { term: string; zero: boolean }
export interface EventBatch { events: EventItem[]; searches: SearchItem[] }

export const MAX_BATCH = 40;
/** Search words are deleted after this many days, and shown only from this many searches. */
export const SEARCH_RETENTION_DAYS = 90;
export const MIN_TERM_SEARCHES = 3;

export const PLACE_ID = /^[A-Za-z0-9_-]{10,255}$/;

const MIN_SEARCH_LENGTH = 3;

/**
 * Search text safe to store, or null. Anything that could be a phone number, a street
 * address, a postcode, an email or a sentence is left out.
 */
export function safeQuery(raw: string): string | null {
  const q = raw.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  if (q.length < MIN_SEARCH_LENGTH || q.length > 40) return null;
  if (/[\p{N}@\p{C}]/u.test(q) || q.split(" ").length > 4) return null;
  return q;
}

/** Keeps only well-formed items from whatever was posted. */
export function cleanBatch(body: unknown, isRegion: (key: string) => boolean): EventBatch {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const list = (v: unknown) =>
    (Array.isArray(v) ? v.slice(0, MAX_BATCH) : []).filter((x): x is Record<string, unknown> => !!x && typeof x === "object");

  const events: EventItem[] = [];
  for (const { event, place, region } of list(b.events)) {
    if (typeof event !== "string" || !Object.hasOwn(SITE_EVENTS, event)) continue;
    const name = event as SiteEvent;
    const needs = SITE_EVENTS[name];
    if (needs === "none") events.push({ event: name });
    else if (needs === "place" && typeof place === "string" && PLACE_ID.test(place)) events.push({ event: name, place });
    else if (needs === "region" && typeof region === "string" && isRegion(region)) events.push({ event: name, region });
  }
  const searches: SearchItem[] = [];
  for (const { term, zero } of list(b.searches)) {
    const safe = typeof term === "string" ? safeQuery(term) : null;
    if (safe) searches.push({ term: safe, zero: zero === true });
  }
  return { events, searches };
}

const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|scrap|monitor|uptime|python|curl|wget|axios|node-fetch|go-http|java\/|facebookexternalhit|embedly|puppeteer|playwright|phantom/i;
/** The browser name is only looked at here, never stored. */
export const looksLikeBot = (userAgent: string | null) => !userAgent || BOT_RE.test(userAgent);
