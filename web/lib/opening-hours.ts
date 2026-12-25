import { WEEKDAYS } from "./buffet-days";

// Google's per-day format: "Monday: 11:30 AM – 2:30 PM, 5:00 – 9:00 PM", "Monday: Closed",
// "Monday: Open 24 hours". The website and the iOS app work out "Open Now" from these lines.

/** Minutes since midnight. `close` <= `open` means it closes the next day. */
interface Range { open: number; close: number }
/** One day's ranges; [] is closed, "24h" is open all day. */
type Day = Range[] | "24h";

interface Point { day: number; hour: number; minute: number }
/** Google's `regularOpeningHours.periods`; day 0 is Sunday. */
export interface Period { open: Point; close?: Point }

const TIME_RE = /^(\d{1,2})(?::([0-5]\d))?\s*([AP]M)?$/i;

function parseTime(raw: string, fallback?: string): { minutes: number; half: string } | null {
  const m = raw.trim().match(TIME_RE);
  const half = (m?.[3] ?? fallback)?.toUpperCase();
  if (!m || !half) return null;
  const h = Number(m[1]);
  if (h < 1 || h > 12) return null;
  return { minutes: ((h % 12) + (half === "PM" ? 12 : 0)) * 60 + Number(m[2] ?? 0), half };
}

function parseDay(text: string): Day | null {
  const t = text.trim();
  if (/^closed$/i.test(t)) return [];
  if (/^open 24 hours$/i.test(t)) return "24h";
  const ranges: Range[] = [];
  for (const part of t.split(",")) {
    const ends = part.split(/\s*[–—-]\s*/);
    if (ends.length !== 2) return null;
    const close = parseTime(ends[1]);
    const open = close && parseTime(ends[0], close.half); // "5:00 – 9:00 PM" means 5 PM
    if (!open || !close || open.minutes === close.minutes) return null;
    const prev = ranges[ranges.length - 1];
    if (prev && (prev.close <= prev.open || open.minutes < prev.close)) return null; // overlapping or out of order
    ranges.push({ open: open.minutes, close: close.minutes });
  }
  return ranges;
}

function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function formatDay(day: Day): string {
  if (day === "24h") return "Open 24 hours";
  // AM/PM on both ends, always: "12:00 – 3:00 PM" is Google's style too, but the apps
  // cannot work out "Open Now" from it.
  return day.map(r => `${formatTime(r.open)} – ${formatTime(r.close)}`).join(", ") || "Closed";
}

function toPeriods(week: Day[]): Period[] {
  if (week.every(d => d === "24h")) return [{ open: { day: 0, hour: 0, minute: 0 } }];
  const at = (day: number, minutes: number): Point => ({ day: day % 7, hour: Math.floor(minutes / 60), minute: minutes % 60 });
  return [6, 0, 1, 2, 3, 4, 5].flatMap((i, day) => { // Sunday first, as Google lists them
    const d = week[i];
    if (d === "24h") return [{ open: at(day, 0), close: at(day + 1, 0) }];
    return d.map(r => ({ open: at(day, r.open), close: at(r.close <= r.open ? day + 1 : day, r.close) }));
  });
}

/**
 * Checks seven "Day: hours" lines and returns them in standard form, Monday first, with the
 * matching `hours_periods`. Throws with a message for the person typing.
 */
export function parseWeek(lines: readonly unknown[]): { hours: string[]; periods: Period[] } {
  if (lines.length !== 7) throw new Error("Opening hours need exactly one line for each day.");
  const week = WEEKDAYS.map(name => {
    const line = lines.find((l): l is string => typeof l === "string" && l.length <= 200 && l.startsWith(`${name}:`));
    if (line === undefined) throw new Error(`Opening hours are missing a line for ${name}.`);
    const day = parseDay(line.slice(name.length + 1));
    if (!day) throw new Error(`${name}: use a form like "11:30 AM – 2:30 PM, 5:00 PM – 9:00 PM", "Closed" or "Open 24 hours".`);
    return day;
  });
  return { hours: WEEKDAYS.map((name, i) => `${name}: ${formatDay(week[i])}`), periods: toPeriods(week) };
}
