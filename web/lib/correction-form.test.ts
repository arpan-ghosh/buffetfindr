import assert from "node:assert/strict";
import { test } from "node:test";
import { PILOT_NOTE, correctionLines, validateCorrection } from "./correction-form";

const base = { restaurant: "Test", city: "Laurel, MD", email: "a@b.co" };

test("a pilot question needs no details and is marked", () => {
  const r = validateCorrection({ ...base, topic: "pilot" });
  assert.ok("form" in r);
  assert.equal(r.form.message, PILOT_NOTE);
  const q = validateCorrection({ ...base, topic: "pilot", message: "How?" });
  assert.ok("form" in q && q.form.message === `${PILOT_NOTE}\n\nHow?`);
  assert.ok(correctionLines(r.form).includes(PILOT_NOTE));
});

test("a correction still needs something to fix", () => {
  assert.ok("error" in validateCorrection(base));
  assert.ok("form" in validateCorrection({ ...base, buffet: "Daily" }));
});
