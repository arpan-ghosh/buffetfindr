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

export function isOpenNow(restaurant: Pick<Restaurant, "hours">): boolean | null {
  if (!restaurant.hours?.length) return null;
  const now = new Date();
  const dayNames = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
  const today = dayNames[now.getDay()];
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
  const cur = now.getHours() * 60 + now.getMinutes();
  return cur >= parse(match[1]) && cur <= parse(match[2]);
}

const UK_POSTCODE_SUFFIX_RE = /\s+[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const UK_POSTCODE_ONLY_RE   = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

export function cityFromAddress(address: string) {
  const parts = address.split(",").map(s => s.trim()).filter(Boolean);
  if (parts.length === 0) return "";
  const last = parts[parts.length - 1];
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
