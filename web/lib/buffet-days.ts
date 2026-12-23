import type { RestaurantSummary } from "./types";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

type Schedule = NonNullable<RestaurantSummary["buffet_schedule"]>;

/** ["Friday","Saturday","Sunday"] → "Fri–Sun"; all seven → "Daily". */
export function formatDays(days: readonly string[]): string {
  const on = WEEKDAYS.map(d => days.includes(d));
  if (on.every(Boolean)) return "Daily";
  const parts: string[] = [];
  for (let i = 0; i < 7; i++) {
    if (!on[i]) continue;
    let end = i;
    while (end < 6 && on[end + 1]) end++;
    const from = WEEKDAYS[i].slice(0, 3);
    parts.push(end === i ? from : `${from}–${WEEKDAYS[end].slice(0, 3)}`);
    i = end;
  }
  return parts.join(", ");
}

/**
 * The badge value for exact days. Cards and the iOS app label BOTH "Daily", so it needs at
 * least six days. Friday counts as weekend when the buffet also runs on Saturday or Sunday.
 * Other mixes have no honest badge and get UNKNOWN, which shows none.
 */
export function scheduleFromDays(days: readonly string[]): Schedule {
  if (days.length >= 6) return "BOTH";
  const weekend = days.includes("Saturday") || days.includes("Sunday");
  const midweek = days.some(d => d !== "Friday" && d !== "Saturday" && d !== "Sunday");
  if (!weekend) return days.length ? "WEEKDAY_ONLY" : "UNKNOWN";
  return midweek ? "UNKNOWN" : "WEEKEND_ONLY";
}
