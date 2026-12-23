import type { NeonQueryFunction } from "@neondatabase/serverless";
import { PRIVATE_FIELDS, sameValue, type Correction, type ListingRow } from "./corrections";

type Sql = NeonQueryFunction<false, false>;

/** Every column a correction may write, with the cast its parameter needs. */
const COLUMN_TYPES: Record<keyof ListingRow, string> = {
  name: "text",
  address: "text",
  phone: "text",
  website: "text",
  is_buffet: "boolean",
  verified: "boolean",
  buffet_score: "integer",
  buffet_confidence: "text",
  buffet_schedule: "text",
  buffet_days: "jsonb",
  buffet_hours: "text",
  hours: "jsonb",
  hours_periods: "jsonb",
  owner_confirmed_at: "timestamptz",
  owner_locked: "text[]",
};
const COLUMNS = Object.keys(COLUMN_TYPES) as (keyof ListingRow)[];

export type SaveResult =
  | { status: "saved"; changed: string[] }
  | { status: "logged" }        // private details only; nothing public changed
  | { status: "nothing" }
  | { status: "not_found" }
  | { status: "conflict" };

/**
 * Reads the row, asks `plan` what to write, then updates it and adds the private log entry
 * in one SQL statement, so neither can happen without the other. The statement only matches
 * the row version `plan` saw (xmin); if something else changed it, plan again on fresh data.
 */
export async function saveCorrection(
  sql: Sql,
  placeId: string,
  plan: (row: ListingRow) => Correction,
): Promise<SaveResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const [found] = await sql(
      `SELECT xmin::text AS version, ${COLUMNS.join(", ")} FROM restaurants WHERE place_id = $1`,
      [placeId],
    );
    if (!found) return { status: "not_found" };
    const row = found as ListingRow & { version: string };

    const { set, details } = plan(row);
    const changed = COLUMNS.filter(c => c in set && !sameValue(set[c], row[c]));
    const hasDetails = PRIVATE_FIELDS.some(f => details[f] && f !== "source");
    if (!changed.length && !hasDetails) return { status: "nothing" };

    const values: unknown[] = [];
    const bind = (v: unknown) => { values.push(v); return `$${values.length}`; };
    const pick = (from: Partial<ListingRow>) =>
      JSON.stringify(Object.fromEntries(changed.map(c => [c, from[c] ?? null])));

    const assignments = changed.map(c => {
      const v = set[c] ?? null;
      const param = COLUMN_TYPES[c] === "jsonb" && v !== null ? JSON.stringify(v) : v;
      return `${c} = ${bind(param)}::${COLUMN_TYPES[c]}`;
    });
    const match = `place_id = ${bind(placeId)} AND xmin::text = ${bind(row.version)}`;
    const target = changed.length
      ? `UPDATE restaurants SET ${assignments.join(", ")}, updated_at = NOW() WHERE ${match} RETURNING place_id`
      : `SELECT place_id FROM restaurants WHERE ${match}`;
    const saved = await sql(
      `WITH target AS (${target})
       INSERT INTO restaurant_corrections (place_id, old_values, new_values, ${PRIVATE_FIELDS.join(", ")})
       SELECT place_id, ${bind(pick(row))}::jsonb, ${bind(pick(set))}::jsonb,
              ${PRIVATE_FIELDS.map(f => `${bind(details[f] ?? null)}::text`).join(", ")}
       FROM target
       RETURNING id`,
      values,
    );
    if (saved.length) return changed.length ? { status: "saved", changed } : { status: "logged" };
  }
  return { status: "conflict" };
}
