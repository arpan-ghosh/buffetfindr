// "Is the buffet on?" worked out from three separate facts we hold: the restaurant's opening
// hours, which days it runs a buffet, and the time where the restaurant is. They are never
// merged into a claim we can't make: opening hours are not buffet hours.
//
// Days are numbered Monday = 0 … Sunday = 6, like WEEKDAYS. Times are minutes.

import { WEEKDAYS, formatDays } from "@/lib/buffet-days";
import { parseWeek } from "@/lib/opening-hours";
import type { RestaurantWithDetails } from "@/lib/types";

export const DAYS = WEEKDAYS;
export const DAY_SHORT = DAYS.map(d => d.slice(0, 3));

const DAY = 1440;
const WEEK = 7 * DAY;

// ── The clock where the restaurant is ─────────────────────────────────────────

const ZONE_STATES: Record<string, string> = {
  "America/New_York": "MD VA DC MA NY PA NJ FL GA OH KY MI NC SC IN CT ON QC",
  "America/Chicago": "IL TX MN WI MO KS TN LA OK NE AL MB",
  "America/Denver": "CO UT NM AB",
  "America/Phoenix": "AZ",
  "America/Los_Angeles": "CA WA NV OR BC",
  "Europe/London": "UK",
  "Asia/Singapore": "SG",
};
const ZONES: Record<string, string> = Object.fromEntries(
  Object.entries(ZONE_STATES).flatMap(([zone, states]) => states.split(" ").map(s => [s, zone])),
);

export interface Moment { day: number; minute: number }

const formatters = new Map<string, Intl.DateTimeFormat>();
let cachedMinute = -1;
const cached = new Map<string, Moment>();

/** Weekday and time of day for a restaurant in `state`; the visitor's own clock if we don't know it. */
export function momentIn(state: string | null | undefined, at: number): Moment {
  const zone = ZONES[state?.toUpperCase() ?? ""] ?? "";
  const minute = Math.floor(at / 60_000);
  if (minute !== cachedMinute) { cached.clear(); cachedMinute = minute; }
  const hit = cached.get(zone);
  if (hit) return hit;

  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...(zone ? { timeZone: zone } : {}),
    });
    formatters.set(zone, f);
  }
  const part = Object.fromEntries(f.formatToParts(at).map(p => [p.type, p.value]));
  const moment = {
    day: (DAYS as readonly string[]).indexOf(part.weekday),
    minute: Number(part.hour) * 60 + Number(part.minute),
  };
  cached.set(zone, moment);
  return moment;
}

// ── Opening hours ─────────────────────────────────────────────────────────────

/** [start, end) in minutes since Monday 00:00; `end` can run past the end of the week. */
type Span = [number, number];
const spansCache = new WeakMap<string[], Span[] | null>();

/** Null when the hours are missing or unreadable, which is not the same as closed. */
function openSpans(hours: string[] | null | undefined): Span[] | null {
  if (!hours?.length) return null;
  const hit = spansCache.get(hours);
  if (hit !== undefined) return hit;
  let spans: Span[] | null;
  try {
    const minuteOf = (p: { day: number; hour: number; minute: number }) => ((p.day + 6) % 7) * DAY + p.hour * 60 + p.minute;
    const raw = parseWeek(hours).periods.map((p): Span => {
      if (!p.close) return [0, WEEK];
      const start = minuteOf(p.open);
      const end = minuteOf(p.close);
      return [start, end <= start ? end + WEEK : end];
    }).sort((a, b) => a[0] - b[0]);
    spans = [];
    for (const s of raw) {
      const last = spans[spans.length - 1];
      if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); // midnight joins two 24-hour days
      else spans.push([...s]);
    }
  } catch {
    spans = null;
  }
  spansCache.set(hours, spans);
  return spans;
}

export function clock(minuteOfWeek: number): string {
  const m = minuteOfWeek % DAY;
  const h = Math.floor(m / 60);
  const mins = m % 60 ? `:${String(m % 60).padStart(2, "0")}` : "";
  return `${h % 12 || 12}${mins} ${h < 12 ? "AM" : "PM"}`;
}

export type Door =
  | { kind: "open"; until: string | null }
  | { kind: "later"; opens: string }                 // closed now, opens again today
  | { kind: "shut"; opens: string | null }           // closed for the rest of today
  | { kind: "unknown" };

export function doorAt(hours: string[] | null | undefined, now: Moment): Door {
  const spans = openSpans(hours);
  if (!spans) return { kind: "unknown" };
  const t = now.day * DAY + now.minute;
  const current = spans.find(([a, b]) => (t >= a && t < b) || (t + WEEK >= a && t + WEEK < b));
  if (current) return { kind: "open", until: current[1] - current[0] >= WEEK ? null : clock(current[1]) };
  if (!spans.length) return { kind: "shut", opens: null };
  const next = spans.find(([a]) => a > t) ?? [spans[0][0] + WEEK, 0];
  const day = Math.floor(next[0] / DAY);
  if (day === now.day) return { kind: "later", opens: clock(next[0]) };
  return { kind: "shut", opens: `${day === now.day + 1 ? "tomorrow" : DAY_SHORT[day % 7]} ${clock(next[0])}` };
}

/** "11:30 AM – 2:30 PM, 5 PM – 10 PM" for one day; "Closed"; null when we have no hours. */
export function hoursOn(hours: string[] | null | undefined, day: number): string | null {
  const line = hours?.find(h => h.startsWith(DAYS[day]));
  if (!line) return null;
  const spans = openSpans(hours);
  if (!spans) return line.slice(line.indexOf(":") + 1).trim();
  if (/open 24 hours/i.test(line)) return "Open 24 hours";
  const own = spans.filter(([a]) => Math.floor(a / DAY) === day);
  return own.map(([a, b]) => `${clock(a)} – ${clock(b)}`).join(", ") || "Closed";
}

// ── Buffet days ───────────────────────────────────────────────────────────────

/** `closed` = the restaurant itself is closed that day, whatever the buffet pattern says. */
export type Pan = "on" | "off" | "closed" | "unknown";

type BuffetFacts = Pick<RestaurantWithDetails, "buffet_schedule" | "hours" | "buffet_days" | "owner_confirmed_at">;

const PATTERN: Record<string, (d: number) => boolean> = {
  BOTH: () => true,
  WEEKEND_ONLY: d => d >= 5,
  WEEKDAY_ONLY: d => d < 5,
  DISCONTINUED: () => false,
};

export function weekOf(r: BuffetFacts): Pan[] {
  const spans = openSpans(r.hours);
  // Exact days are public only once the restaurant has confirmed them.
  const exact = r.owner_confirmed_at && r.buffet_schedule !== "DISCONTINUED" && r.buffet_days?.length ? r.buffet_days : null;
  const pattern = PATTERN[r.buffet_schedule ?? ""];
  return DAYS.map((name, d) => {
    if (exact) return exact.includes(name) ? "on" : "off";
    if (spans && !spans.some(([a, b]) => a < (d + 1) * DAY && b > d * DAY && (Math.floor(a / DAY) === d || b - a >= DAY))) return "closed";
    if (!pattern) return "unknown";
    return pattern(d) ? "on" : "off";
  });
}

/** Short name for the pattern: "Daily", "Weekends", "Fri–Sun". Null when we don't know. */
export function patternLabel(r: BuffetFacts): string | null {
  if (r.owner_confirmed_at && r.buffet_schedule !== "DISCONTINUED" && r.buffet_days?.length) return formatDays(r.buffet_days);
  switch (r.buffet_schedule) {
    case "BOTH": return "Daily";
    case "WEEKEND_ONLY": return "Weekends only";
    case "WEEKDAY_ONLY": return "Weekdays only";
    case "DISCONTINUED": return "Reportedly ended";
    default: return null;
  }
}

/** Name of the next day with a buffet after `from`: "tomorrow", "Saturday". */
function nextBuffet(week: Pan[], from: number): string | null {
  for (let i = 1; i <= 7; i++) if (week[(from + i) % 7] === "on") return i === 1 ? "tomorrow" : DAYS[(from + i) % 7];
  return null;
}

// ── The answer ────────────────────────────────────────────────────────────────

export type Group = "go" | "soon" | "maybe" | "tomorrow" | "other";

export interface Answer {
  group: Group;
  door: Door;
  today: number;
  week: Pan[];
  /** One plain sentence for the detail page. */
  headline: string;
  /** What to know next. */
  detail: string;
  /** The two halves of a list row. */
  doorText: string;
  buffetText: string;
}

export function doorText(door: Door): string {
  switch (door.kind) {
    case "open": return door.until ? `Open until ${door.until}` : "Open 24 hours";
    case "later": return `Opens ${door.opens}`;
    case "shut": return door.opens ? `Closed, opens ${door.opens}` : "Closed";
    default: return "Hours unknown";
  }
}

export function answer(r: BuffetFacts & { state: string }, at: number): Answer {
  const now = momentIn(r.state, at);
  const door = doorAt(r.hours, now);
  const week = weekOf(r);
  const pan = week[now.day];
  const next = nextBuffet(week, now.day);
  const known = week.some(p => p === "on");
  const base = { door, today: now.day, week, doorText: doorText(door) };
  const when = (d: string) => (d === "tomorrow" ? "tomorrow" : `on ${d}`);

  if (r.buffet_schedule === "DISCONTINUED") {
    return { ...base, group: "other", headline: "The buffet has reportedly ended.", detail: "Reviews say it stopped. Call before you go.", buffetText: "Buffet reportedly ended" };
  }

  if (door.kind === "shut") {
    return {
      ...base,
      group: next === "tomorrow" ? "tomorrow" : "other",
      headline: "Closed for today.",
      detail: next ? `Next buffet day is ${next}.` : known ? "" : "We don’t know which days the buffet runs.",
      buffetText: next ? `Buffet ${when(next)}` : "Buffet days unknown",
    };
  }

  const until = door.kind === "open" && door.until ? ` until ${door.until}` : "";
  if (pan === "on") {
    if (door.kind === "open") return { ...base, group: "go", headline: "Buffet day, and they’re open.", detail: `The restaurant is open${until}.`, buffetText: "Buffet today" };
    if (door.kind === "later") return { ...base, group: "soon", headline: `Buffet day. Opens at ${door.opens}.`, detail: "The restaurant is closed right now.", buffetText: "Buffet today" };
    return { ...base, group: "maybe", headline: "Buffet day.", detail: "We don’t have their opening hours.", buffetText: "Buffet today" };
  }
  if (pan === "unknown") {
    return {
      ...base,
      group: "maybe",
      headline: door.kind === "open" ? "Open now. Buffet days unknown." : door.kind === "later" ? `Opens at ${door.opens}. Buffet days unknown.` : "Buffet days unknown.",
      detail: `${until ? `Open${until}. ` : ""}Call to ask if the buffet is on.`,
      buffetText: "Buffet days unknown",
    };
  }
  return {
    ...base,
    group: "other",
    headline: "No buffet today.",
    detail: `${next ? `Next buffet day is ${next}. ` : ""}${until ? `The restaurant is open${until}.` : ""}`.trim(),
    buffetText: next ? `Buffet ${when(next)}` : "No buffet today",
  };
}
