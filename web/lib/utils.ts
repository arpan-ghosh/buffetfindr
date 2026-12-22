import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Restaurant } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(str: string) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function photoUrl(ref: string, _apiKey: string, width = 600, index = 0) {
  // Route through our own proxy — key stays server-side only
  return `/api/photo?ref=${encodeURIComponent(ref)}&w=${width}&i=${index}`;
}

export function priceLabel(level?: string | number | null) {
  if (!level) return null;
  const n = typeof level === "string" ? level.length : level;
  return "$".repeat(Math.min(n, 4));
}

const DAY_NAMES = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

// Singapore is UTC+8 all year, so its opening hours can be read on Singapore time from
// anywhere. Every other state uses the viewer's own clock.
const FIXED_UTC_OFFSET_HOURS: Record<string, number> = { SG: 8 };

/** Day of week and minutes since midnight, for a restaurant in `state`. */
function clockFor(state?: string | null) {
  const now = new Date();
  const offset = FIXED_UTC_OFFSET_HOURS[state ?? ""];
  if (offset === undefined) return { day: now.getDay(), minutes: now.getHours() * 60 + now.getMinutes() };
  const there = new Date(now.getTime() + offset * 3_600_000);
  return { day: there.getUTCDay(), minutes: there.getUTCHours() * 60 + there.getUTCMinutes() };
}

/** "Monday" … "Sunday": the day it is for a restaurant in `state`. */
export function todayName(state?: string | null) {
  return DAY_NAMES[clockFor(state).day];
}

export function isOpenNow(restaurant: Pick<Restaurant, "hours" | "state">): boolean | null {
  if (!restaurant.hours?.length) return null;
  const { day, minutes: cur } = clockFor(restaurant.state);
  const today = DAY_NAMES[day];
  const todayHours = restaurant.hours.find(h => h.startsWith(today));
  if (!todayHours) return null;
  if (todayHours.includes("Closed")) return false;
  const match = todayHours.match(/(\d+:\d+\s*[AP]M)\s*[–-]\s*(\d+:\d+\s*[AP]M)/i);
  if (!match) return null;
  const parse = (t: string) => {
    const [time, period] = t.trim().split(/\s+/);
    let [h, m] = time.split(":").map(Number);
    if (period?.toUpperCase() === "PM" && h !== 12) h += 12;
    if (period?.toUpperCase() === "AM" && h === 12) h = 0;
    return h * 60 + m;
  };
  return cur >= parse(match[1]) && cur <= parse(match[2]);
}

const UK_POSTCODE_SUFFIX_RE = /\s+[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const UK_POSTCODE_ONLY_RE   = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
/** Last part of a Singapore address: "Singapore 217959". */
const SINGAPORE_SUFFIX_RE   = /\bSingapore(\s+\d{6})?$/;

/** The location line on small cards: "Rockville, MD". In Singapore, a city-state, the street. */
export function shortLocation(address: string, state: string) {
  if (state === "SG") return address.split(",")[0].trim();
  return `${cityFromAddress(address)}, ${state}`;
}

/** Distance from the user, in km for Singapore restaurants and miles elsewhere. */
export function formatDistance(distanceMi: number | null | undefined, state?: string | null): string | null {
  if (distanceMi == null || !Number.isFinite(distanceMi) || distanceMi < 0) return null;
  const [value, unit] = state === "SG" ? [distanceMi * 1.609344, "km"] : [distanceMi, "mi"];
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${unit}`;
}

export function cityFromAddress(address: string) {
  const parts = address.split(",").map(s => s.trim()).filter(Boolean);
  if (parts.length === 0) return "";
  const last = parts[parts.length - 1];
  if (SINGAPORE_SUFFIX_RE.test(last)) return "Singapore";
  if (last === "UK" || last === "United Kingdom") {
    const townPart = parts[parts.length - 2] ?? "";
    if (UK_POSTCODE_ONLY_RE.test(townPart)) {
      return parts[parts.length - 3] ?? townPart;
    }
    const stripped = townPart.replace(UK_POSTCODE_SUFFIX_RE, "").trim();
    return stripped || parts[parts.length - 3] || parts[0];
  }
  return parts.length >= 3 ? parts[parts.length - 3] : parts[0];
}
