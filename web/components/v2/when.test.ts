// Run with: npx tsx --test components/v2/when.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { answer, doorAt, hoursOn, momentIn, weekOf } from "./when";

const split = ["Monday: Closed", ...["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(d => `${d}: 11:30 AM – 2:30 PM, 5:00 – 9:00 PM`)];
const late = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(d => `${d}: 5:00 PM – 2:00 AM`);

test("uses the restaurant's clock, not the visitor's", () => {
  const at = Date.parse("2026-12-23T03:00:00Z"); // Tuesday 10 PM in New York, Wednesday 11 AM in Singapore
  assert.deepEqual(momentIn("MD", at), { day: 1, minute: 22 * 60 });
  assert.deepEqual(momentIn("SG", at), { day: 2, minute: 11 * 60 });
  assert.deepEqual(momentIn("UK", at), { day: 2, minute: 3 * 60 });
});

test("reads both sittings of the day", () => {
  assert.deepEqual(doorAt(split, { day: 1, minute: 12 * 60 }), { kind: "open", until: "2:30 PM" });
  assert.deepEqual(doorAt(split, { day: 1, minute: 15 * 60 }), { kind: "later", opens: "5 PM" });
  assert.deepEqual(doorAt(split, { day: 1, minute: 18 * 60 }), { kind: "open", until: "9 PM" });
  assert.deepEqual(doorAt(split, { day: 1, minute: 22 * 60 }), { kind: "shut", opens: "tomorrow 11:30 AM" });
  assert.deepEqual(doorAt(split, { day: 6, minute: 22 * 60 }), { kind: "shut", opens: "Tue 11:30 AM" });
});

test("stays open past midnight, including Sunday into Monday", () => {
  assert.deepEqual(doorAt(late, { day: 2, minute: 60 }), { kind: "open", until: "2 AM" });
  assert.deepEqual(doorAt(late, { day: 0, minute: 60 }), { kind: "open", until: "2 AM" });
});

test("missing hours are unknown, not closed", () => {
  assert.deepEqual(doorAt([], { day: 0, minute: 0 }), { kind: "unknown" });
  assert.equal(hoursOn([], 0), null);
  assert.equal(hoursOn(split, 0), "Closed");
  assert.equal(hoursOn(split, 1), "11:30 AM – 2:30 PM, 5 PM – 9 PM");
});

test("a daily buffet is not on when the restaurant is closed", () => {
  assert.deepEqual(weekOf({ buffet_schedule: "BOTH", hours: split }), ["closed", "on", "on", "on", "on", "on", "on"]);
  assert.deepEqual(weekOf({ buffet_schedule: "WEEKEND_ONLY", hours: [] }), ["off", "off", "off", "off", "off", "on", "on"]);
});

test("exact days need the restaurant's confirmation", () => {
  const r = { buffet_schedule: "BOTH" as const, hours: [], buffet_days: ["Friday"] };
  assert.equal(weekOf(r)[0], "on");
  assert.deepEqual(weekOf({ ...r, owner_confirmed_at: "2026-12-01" }), ["off", "off", "off", "off", "on", "off", "off"]);
});

test("groups answer the question", () => {
  const at = (iso: string) => Date.parse(iso);
  const r = { hours: split, state: "MD" };
  assert.equal(answer({ ...r, buffet_schedule: "BOTH" }, at("2026-12-22T17:00:00Z")).group, "go"); // Tue noon
  assert.equal(answer({ ...r, buffet_schedule: "BOTH" }, at("2026-12-22T21:00:00Z")).group, "soon"); // Tue 4 PM
  assert.equal(answer({ ...r, buffet_schedule: "UNKNOWN" }, at("2026-12-22T17:00:00Z")).group, "maybe");
  assert.equal(answer({ ...r, buffet_schedule: "WEEKEND_ONLY" }, at("2026-12-22T17:00:00Z")).buffetText, "Buffet on Saturday");
  assert.equal(answer({ ...r, buffet_schedule: "BOTH" }, at("2026-12-23T03:30:00Z")).group, "tomorrow"); // Tue 10:30 PM
});
