// Rules for correcting a listing from the admin page. No database or server imports, so the
// admin form shares the lists below. lib/save-correction.ts does the writing.
import { WEEKDAYS, scheduleFromDays } from "./buffet-days";
import { parseWeek } from "./opening-hours";

/** What the admin page may edit. Also the only values allowed in restaurants.owner_locked. */
export const EDITABLE_FIELDS = [
  "name", "address", "phone", "website", "is_buffet",
  "buffet_schedule", "buffet_days", "buffet_hours", "hours",
] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];

export const SCHEDULES = ["BOTH", "WEEKEND_ONLY", "WEEKDAY_ONLY", "DISCONTINUED", "UNKNOWN"] as const;
export const SOURCES = ["phone", "email", "in_person", "website", "other"] as const;

/** Stored in restaurant_corrections only. Never copy these to the public restaurants table. */
export const PRIVATE_FIELDS = ["buffet_price", "contact_name", "contact_email", "contact_phone", "source", "notes"] as const;
export type PrivateDetails = Partial<Record<(typeof PRIVATE_FIELDS)[number], string>>;

/** The current row, as far as corrections need it. */
export interface ListingRow {
  name: string;
  address: string | null;
  phone: string | null;
  website: string | null;
  is_buffet: boolean | null;
  verified: boolean | null;
  buffet_score: number | null;
  buffet_confidence: string | null;
  buffet_schedule: string | null;
  buffet_days: string[] | null;
  buffet_hours: string | null;
  hours: string[] | null;
  hours_periods: unknown;
  owner_confirmed_at: string | Date | null;
  owner_locked: string[];
}

/** Columns to write, and the private details to log with them. */
export interface Correction {
  set: Partial<ListingRow>;
  details: PrivateDetails;
}

/** The request is wrong; the message is safe to show. */
export class InvalidCorrection extends Error {}

const fail = (message: string): never => { throw new InvalidCorrection(message); };

// ── Values ────────────────────────────────────────────────────────────────────

const CONTROL_CHARS = /[\u0000-\u001f\u007f\u2028\u2029]/;

function text(label: string, value: unknown, max: number): string {
  if (typeof value !== "string") return fail(`${label} must be text.`);
  const t = value.trim();
  if (CONTROL_CHARS.test(t)) return fail(`${label} must be a single line.`);
  if (t.length > max) return fail(`${label} is too long (${max} characters at most).`);
  return t;
}

function phone(label: string, value: unknown): string | null {
  const t = text(label, value, 40);
  if (!t) return null;
  const digits = t.replace(/\D/g, "").length;
  if (!/^\+?[\d\s().-]+(?:(?:x|ext\.?)\s*\d+)?$/i.test(t) || digits < 7 || digits > 20) {
    return fail(`${label} doesn't look like a phone number.`);
  }
  return t;
}

function website(value: unknown): string | null {
  const t = text("Website", value, 500);
  if (!t) return null;
  let url: URL;
  try { url = new URL(t); } catch { return fail("Website must be a full address starting with https:// or http://."); }
  if (url.protocol !== "https:" && url.protocol !== "http:") return fail("Website must start with https:// or http://.");
  if (url.username || url.password || !url.hostname.includes(".")) return fail("Website address isn't valid.");
  return url.href;
}

function days(value: unknown): string[] | null {
  if (!Array.isArray(value)) return fail("Buffet days must be a list of weekdays.");
  if (value.some(d => !(WEEKDAYS as readonly unknown[]).includes(d))) return fail("Buffet days must be weekday names.");
  if (new Set(value).size !== value.length) return fail("Buffet days has a day twice.");
  return value.length ? WEEKDAYS.filter(d => value.includes(d)) : null;
}

/** One submitted field as the columns it sets. Null or "" clears a field that may be empty. */
function columnsFor(field: EditableField, value: unknown): Partial<ListingRow> {
  switch (field) {
    case "name":
      return { name: text("Name", value, 150) || fail("Name can't be empty.") };
    case "address": {
      const t = text("Address", value, 300);
      // City and state on the site are read from the comma-separated parts.
      if (!t.includes(",")) return fail("Address must keep the full form: street, city, state and ZIP, country.");
      return { address: t };
    }
    case "phone":
      return { phone: value === null ? null : phone("Phone", value) };
    case "website":
      return { website: value === null ? null : website(value) };
    case "is_buffet":
      if (typeof value !== "boolean") return fail("is_buffet must be true or false.");
      return { is_buffet: value };
    case "buffet_schedule":
      if (value !== null && !(SCHEDULES as readonly unknown[]).includes(value)) return fail("Unknown buffet schedule.");
      return { buffet_schedule: value as string | null };
    case "buffet_days":
      return { buffet_days: value === null ? null : days(value) };
    case "buffet_hours":
      return { buffet_hours: value === null ? null : text("Buffet hours", value, 120) || null };
    case "hours": {
      if (value === null) return { hours: null, hours_periods: null };
      if (!Array.isArray(value)) return fail("Opening hours must be a list.");
      try {
        const { hours, periods } = parseWeek(value);
        return { hours, hours_periods: periods };
      } catch (err) {
        return fail((err as Error).message);
      }
    }
  }
}

// ── Request ───────────────────────────────────────────────────────────────────

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isEditable = (f: unknown): f is EditableField => (EDITABLE_FIELDS as readonly unknown[]).includes(f);

function fieldList(label: string, value: unknown): EditableField[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every(isEditable)) return fail(`"${label}" must be a list of editable fields.`);
  return value;
}

function privateDetails(value: unknown): PrivateDetails {
  if (value === undefined) return {};
  if (!isObject(value)) return fail(`"private" must be an object.`);
  const out: PrivateDetails = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!(PRIVATE_FIELDS as readonly string[]).includes(key)) return fail(`Unknown private field "${key}".`);
    if (raw === null || raw === "") continue;
    let v: string | null;
    switch (key as (typeof PRIVATE_FIELDS)[number]) {
      case "notes":
        if (typeof raw !== "string" || raw.includes("\u0000")) return fail("Notes must be text.");
        if (raw.length > 2000) return fail("Notes are too long (2000 characters at most).");
        v = raw.trim();
        break;
      case "source":
        if (!(SOURCES as readonly unknown[]).includes(raw)) return fail("Unknown source.");
        v = raw as string;
        break;
      case "contact_email":
        v = text("Contact email", raw, 200);
        if (v && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v)) return fail("Contact email isn't valid.");
        break;
      case "contact_phone":
        v = phone("Contact phone", raw);
        break;
      case "contact_name":
        v = text("Contact name", raw, 120);
        break;
      case "buffet_price":
        v = text("Buffet price", raw, 100);
        break;
    }
    if (v) out[key as keyof PrivateDetails] = v;
  }
  return out;
}

const BODY_KEYS = new Set(["kind", "action", "place_id", "changes", "lock", "unlock", "confirmed", "private"]);

export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Turns an edit_restaurant request into the columns to write.
 *
 *   changes    { field: value } for the fields being corrected; each one gets locked
 *   lock       fields to lock without changing
 *   unlock     fields to hand back to seeding and analysis
 *   confirmed  true: the restaurant confirmed its buffet days/hours just now
 *              false: withdraw that. Left out: kept, unless the buffet facts change.
 *   private    price, contact and notes for the private log
 */
export function planEdit(body: Record<string, unknown>, row: ListingRow): Correction {
  for (const key of Object.keys(body)) if (!BODY_KEYS.has(key)) fail(`Unknown property "${key}".`);
  const changes = body.changes ?? {};
  if (!isObject(changes)) return fail(`"changes" must be an object.`);
  if (body.confirmed !== undefined && typeof body.confirmed !== "boolean") fail(`"confirmed" must be true or false.`);

  const set: Partial<ListingRow> = {};
  const lock = new Set<string>(fieldList("lock", body.lock));
  const unlock = new Set<string>(fieldList("unlock", body.unlock));
  for (const [field, value] of Object.entries(changes)) {
    if (!isEditable(field)) return fail(`"${field}" can't be edited.`);
    Object.assign(set, columnsFor(field, value));
    lock.add(field);
  }

  // Badge, days and hours must tell one story.
  if (set.buffet_schedule === "DISCONTINUED") {
    if (set.buffet_days || set.buffet_hours) fail("A discontinued buffet can't have buffet days or hours.");
    set.buffet_days = null;
    set.buffet_hours = null;
  } else if (set.buffet_days && set.buffet_schedule === undefined) {
    set.buffet_schedule = scheduleFromDays(set.buffet_days);
    lock.add("buffet_schedule");
  }
  const after = { ...row, ...set };
  if (after.buffet_schedule === "DISCONTINUED" && (after.buffet_days || after.buffet_hours)) {
    fail("This buffet is marked discontinued. Choose its buffet days or another badge first.");
  }

  // Lists leave out scores under 30, so listing a buffet by hand raises its score as well.
  if (set.is_buffet === true) Object.assign(set, verifiedBuffet(row));

  const buffetFactsChanged = (["buffet_schedule", "buffet_days", "buffet_hours"] as const)
    .some(f => f in set && !sameValue(set[f], row[f]));
  if (body.confirmed === true) {
    if (!after.buffet_days && !after.buffet_hours && after.buffet_schedule !== "DISCONTINUED") {
      fail("Add the buffet days or hours the restaurant confirmed.");
    }
    set.owner_confirmed_at = new Date().toISOString();
    // is_buffet too, or the next seed could take a confirmed buffet off the site.
    for (const f of ["buffet_schedule", "buffet_days", "buffet_hours", "is_buffet"]) lock.add(f);
  } else if (body.confirmed === false || buffetFactsChanged) {
    set.owner_confirmed_at = null; // the restaurant hasn't confirmed what the listing says now
  }

  for (const f of unlock) if (lock.has(f)) fail(`"${f}" can't be unlocked while it is being corrected or confirmed.`);
  set.owner_locked = EDITABLE_FIELDS.filter(f => !unlock.has(f) && (lock.has(f) || row.owner_locked.includes(f)));

  return { set, details: privateDetails(body.private) };
}

function verifiedBuffet(row: ListingRow): Partial<ListingRow> {
  return {
    is_buffet: true,
    verified: true,
    buffet_confidence: "HIGH",
    buffet_score: Math.max(row.buffet_score ?? 0, 80),
  };
}

/** The one-tap actions on the Flagged Feedback tab, locked so a seed can't undo them. */
export function planModeration(
  action: "mark_discontinued" | "remove_buffet" | "verify_buffet",
  row: ListingRow,
): Correction {
  const lock = (f: EditableField) => EDITABLE_FIELDS.filter(x => x === f || row.owner_locked.includes(x));
  const details = { source: "moderation", notes: action };
  switch (action) {
    case "mark_discontinued":
      return {
        set: {
          buffet_schedule: "DISCONTINUED", buffet_days: null, buffet_hours: null, owner_confirmed_at: null,
          owner_locked: lock("buffet_schedule"),
        },
        details,
      };
    case "remove_buffet":
      return { set: { is_buffet: false, owner_locked: lock("is_buffet") }, details };
    case "verify_buffet":
      return { set: { ...verifiedBuffet(row), owner_locked: lock("is_buffet") }, details };
  }
}
