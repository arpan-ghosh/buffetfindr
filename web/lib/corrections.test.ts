// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { formatDays, scheduleFromDays } from "./buffet-days";
import { InvalidCorrection, planEdit, planModeration, type ListingRow } from "./corrections";
import { jsonLdHtml } from "./json-ld";
import { parseWeek } from "./opening-hours";
import { isOpenNow } from "./utils";

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const FRI_SUN = ["Friday", "Saturday", "Sunday"];
const row = (over: Partial<ListingRow> = {}): ListingRow => ({
  name: "Taj", address: "1 Main St, Rockville, MD 20850, USA", phone: null, website: null,
  is_buffet: true, verified: false, buffet_score: 50, buffet_confidence: "MEDIUM", buffet_schedule: "UNKNOWN",
  buffet_days: null, buffet_hours: null, hours: null, hours_periods: null, owner_confirmed_at: null, owner_locked: [], ...over,
});
const edit = (body: Record<string, unknown>, r = row()) => planEdit(body, r).set;
const rejects = (body: Record<string, unknown>, r = row()) =>
  assert.throws(() => planEdit(body, r), InvalidCorrection, JSON.stringify(body));

test("days are named and mapped to an honest badge", () => {
  assert.equal(formatDays(FRI_SUN), "Fri–Sun");
  assert.equal(formatDays(["Sunday", "Monday", "Tuesday", "Wednesday"]), "Mon–Wed, Sun");
  assert.equal(formatDays(WEEK), "Daily");
  assert.equal(scheduleFromDays(WEEK), "BOTH");
  assert.equal(scheduleFromDays(WEEK.slice(1)), "BOTH");
  assert.equal(scheduleFromDays(FRI_SUN), "WEEKEND_ONLY");
  assert.equal(scheduleFromDays(["Sunday"]), "WEEKEND_ONLY");
  assert.equal(scheduleFromDays(WEEK.slice(0, 5)), "WEEKDAY_ONLY");
  assert.equal(scheduleFromDays(["Wednesday", "Sunday"]), "UNKNOWN");
});

test("opening hours: Google's forms are read and matching periods built", () => {
  const { hours, periods } = parseWeek([
    "Tuesday: 11:30\u202fAM\u2009–\u20092:30\u202fPM, 5:00 – 9:00 PM", "Monday: closed", "Wednesday: 12:00 – 3:00 PM",
    "Thursday: 5 PM - 1 AM", "Friday: Open 24 hours", "Saturday: Closed", "Sunday: 6:00 PM – 12:00 AM",
  ]);
  assert.deepEqual(hours.slice(0, 5), [
    "Monday: Closed", "Tuesday: 11:30 AM – 2:30 PM, 5:00 PM – 9:00 PM", "Wednesday: 12:00 PM – 3:00 PM",
    "Thursday: 5:00 PM – 1:00 AM", "Friday: Open 24 hours",
  ]);
  const at = (day: number, hour: number, minute = 0) => ({ day, hour, minute });
  assert.deepEqual(periods, [
    { open: at(0, 18), close: at(1, 0) },
    { open: at(2, 11, 30), close: at(2, 14, 30) }, { open: at(2, 17), close: at(2, 21) },
    { open: at(3, 12), close: at(3, 15) }, { open: at(4, 17), close: at(5, 1) }, { open: at(5, 0), close: at(6, 0) },
  ]);
  assert.deepEqual(parseWeek(WEEK.map(d => `${d}: Open 24 hours`)).periods, [{ open: at(0, 0) }]);
  // The Open Now code can read what we write.
  const { hours: noon } = parseWeek(WEEK.map(d => `${d}: 12:00 – 3:00 PM`));
  assert.notEqual(isOpenNow({ hours: noon, state: "MD" }), null);
});

test("opening hours: bad input is refused", () => {
  const week = (monday: string) => WEEK.map(d => `${d}: ${d === "Monday" ? monday : "Closed"}`);
  for (const bad of ["", "lunch", "11:30 – 14:30", "13:00 PM – 2:00 PM", "9 AM – 9 AM", "5 PM – 9 PM, 11 AM – 2 PM", "11 AM – 3 PM, 2 PM – 5 PM"]) {
    rejects({ changes: { hours: week(bad) } });
  }
  rejects({ changes: { hours: week("Closed").slice(1) } });
  rejects({ changes: { hours: [...week("Closed").slice(1), "Funday: Closed"] } });
  rejects({ changes: { hours: "Monday: Closed" } });
});

test("only listed fields with valid values get through", () => {
  for (const changes of [
    { buffet_score: 100 }, { owner_locked: [] }, { verified: true }, { id: 1 }, { contact_email: "a@b.co" },
    { website: "javascript:alert(1)" }, { website: "ftp://a.com" }, { website: "taj.com" }, { website: "https://u:p@a.com" },
    { phone: "call me" }, { phone: "123" }, { phone: 3015550123 }, { name: "  " }, { name: null }, { name: "a\nb" }, { name: "x".repeat(151) },
    { address: "" }, { address: "Rockville" }, { is_buffet: "true" }, { is_buffet: null }, { buffet_schedule: "SOMETIMES" },
    { buffet_days: ["Fri"] }, { buffet_days: ["Friday", "Friday"] }, { buffet_days: "Friday" }, { buffet_hours: "x".repeat(121) },
  ]) rejects({ changes });
  rejects({ changes: [] });
  rejects({ surprise: 1 });
  rejects({ lock: ["buffet_score"] });
  rejects({ confirmed: "yes" });
  rejects({ private: { ssn: "1" } });
  rejects({ private: { contact_email: "nope" } });
  rejects({ private: { source: "moderation" } });

  const set = edit({ changes: { website: " https://taj.com/menu ", phone: "+44 20 7946 0958", buffet_hours: "" } });
  assert.equal(set.website, "https://taj.com/menu");
  assert.equal(set.phone, "+44 20 7946 0958");
  assert.equal(set.buffet_hours, null);
});

test("edits lock what they touch, and nothing else", () => {
  assert.deepEqual(edit({ changes: { phone: "" } }, row({ owner_locked: ["hours"] })).owner_locked, ["phone", "hours"]);
  assert.deepEqual(edit({ unlock: ["hours"] }, row({ owner_locked: ["hours", "phone"] })).owner_locked, ["phone"]);
  rejects({ changes: { phone: "" }, unlock: ["phone"] });
  rejects({ changes: { buffet_days: FRI_SUN }, unlock: ["buffet_schedule"] });
});

test("days set the badge, unless one is chosen", () => {
  const set = edit({ changes: { buffet_days: ["Sunday", "Friday", "Saturday"] } });
  assert.deepEqual(set.buffet_days, FRI_SUN);
  assert.equal(set.buffet_schedule, "WEEKEND_ONLY");
  assert.deepEqual(set.owner_locked, ["buffet_schedule", "buffet_days"]);
  assert.equal(edit({ changes: { buffet_days: FRI_SUN, buffet_schedule: "BOTH" } }).buffet_schedule, "BOTH");
});

test("confirmation covers only what the restaurant confirmed", () => {
  const set = edit({ changes: { buffet_days: FRI_SUN }, confirmed: true });
  assert.ok(set.owner_confirmed_at);
  assert.deepEqual(set.owner_locked, ["is_buffet", "buffet_schedule", "buffet_days", "buffet_hours"]);
  rejects({ confirmed: true }); // nothing to confirm

  const was = row({ buffet_days: FRI_SUN, buffet_schedule: "WEEKEND_ONLY", owner_confirmed_at: "2026-12-01T00:00:00Z" });
  assert.equal(edit({ changes: { buffet_days: ["Sunday"] } }, was).owner_confirmed_at, null);
  assert.equal("owner_confirmed_at" in edit({ changes: { phone: "301-555-0123" } }, was), false);
  assert.equal(edit({ confirmed: false }, was).owner_confirmed_at, null);
});

test("a discontinued buffet has no days", () => {
  const was = row({ buffet_days: FRI_SUN, buffet_hours: "11 AM" });
  const set = edit({ changes: { buffet_schedule: "DISCONTINUED" } }, was);
  assert.equal(set.buffet_days, null);
  assert.equal(set.buffet_hours, null);
  rejects({ changes: { buffet_schedule: "DISCONTINUED", buffet_days: FRI_SUN } });
  rejects({ changes: { buffet_hours: "11 AM" } }, row({ buffet_schedule: "DISCONTINUED" }));
  assert.equal(edit({ changes: { buffet_days: FRI_SUN } }, row({ buffet_schedule: "DISCONTINUED" })).buffet_schedule, "WEEKEND_ONLY");
});

test("listing a buffet by hand lifts it over the score cut-off", () => {
  const set = edit({ changes: { is_buffet: true } }, row({ is_buffet: false, buffet_score: 5 }));
  assert.equal(set.buffet_score, 80);
  assert.equal(set.buffet_confidence, "HIGH");
  assert.deepEqual(planModeration("remove_buffet", row({ owner_locked: ["phone"] })).set, { is_buffet: false, owner_locked: ["phone", "is_buffet"] });
});

test("private details stay out of the public columns", () => {
  const { set, details } = planEdit({ private: { buffet_price: "$16", contact_name: "Owner", notes: "a\nb", source: "phone" } }, row());
  assert.deepEqual(details, { buffet_price: "$16", contact_name: "Owner", notes: "a\nb", source: "phone" });
  assert.deepEqual(set, { owner_locked: [] });
});

test("JSON-LD cannot close its script tag", () => {
  const html = jsonLdHtml({ name: "</script><script>alert(1)</script>" });
  assert.ok(!html.includes("<"));
  assert.equal(JSON.parse(html).name, "</script><script>alert(1)</script>");
});
