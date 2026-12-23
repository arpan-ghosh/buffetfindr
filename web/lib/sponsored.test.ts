import assert from "node:assert/strict";
import { test } from "node:test";
import { pinSponsors, runningSponsors, type Sponsor } from "./sponsored";

const now = Date.parse("2027-01-10T12:00:00Z");
const s = (place_id: string, region = "dmv", ends_at = "2027-02-01T00:00:00Z"): Sponsor => ({ place_id, region, ends_at });
const rows = ["a", "b", "c", "d", "e"].map(place_id => ({ place_id }));
const ids = (r: { place_id: string }[]) => r.map(x => x.place_id).join("");

test("a spot stops at its end time, even in a cached answer", () => {
  const end = "2027-01-10T12:00:00Z";
  assert.equal(runningSponsors([s("a", "dmv", end)], now - 1).length, 1);
  assert.equal(runningSponsors([s("a", "dmv", end)], now).length, 0);
  assert.equal(runningSponsors([s("a", "dmv", "nonsense")], now).length, 0);
});

test("the first spot changes from day to day", () => {
  const list = [s("a"), s("b"), s("c")];
  const firsts = [0, 1, 2].map(d => runningSponsors(list, now + d * 86_400_000)[0].place_id);
  assert.deepEqual([...firsts].sort(), ["a", "b", "c"]);
});

test("sponsors go first, nothing is lost, repeated or added", () => {
  const { rows: out, pinned } = pinSponsors(rows, [s("d"), s("b"), s("hidden")], "dmv");
  assert.equal(ids(out), "dbace");
  assert.deepEqual([...pinned], ["d", "b"]);
});

test("only the metro's own spots, and at most three", () => {
  assert.equal(ids(pinSponsors(rows, [s("e", "nyc")], "dmv").rows), "abcde");
  assert.equal(ids(pinSponsors(rows, [s("e", "nyc")], null).rows), "eabcd");
  assert.equal(pinSponsors(rows, ["e", "d", "c", "b"].map(x => s(x)), "dmv").pinned.size, 3);
  assert.equal(pinSponsors(rows, [], "dmv").rows, rows);
});
