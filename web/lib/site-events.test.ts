import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_BATCH, cleanBatch, looksLikeBot, safeQuery } from "./site-events";

const isRegion = (r: string) => r === "dmv";

test("search words that could identify someone are never kept", () => {
  for (const q of ["301 555 0123", "12 main st", "me@example.com", "sw1a 1aa", "a b c d e", "ab", "x".repeat(41), "٣٠١", "１２３", "me＠example"]) {
    assert.equal(safeQuery(q), null, q);
  }
  assert.equal(safeQuery("  Saffron   PALACE "), "saffron palace");
  assert.equal(safeQuery("São Paulo"), "são paulo");
});

test("only known events with the right details are kept, and nothing else from the request", () => {
  const { events, searches } = cleanBatch({
    ip: "192.0.2.1",
    events: [
      { event: "page_view", place: "ChIJsomething123", user: "x" },
      { event: "listing_view", place: "ChIJsomething123" },
      { event: "listing_view", place: "'; drop table" },
      { event: "region_view", region: "dmv" },
      { event: "region_view", region: "nowhere" },
      { event: "constructor" }, null, "page_view",
    ],
    searches: [{ term: "Dosa", zero: true, who: "x" }, { term: "555 1234" }, { term: 5 }],
  }, isRegion);
  assert.deepEqual(events, [
    { event: "page_view" }, { event: "listing_view", place: "ChIJsomething123" }, { event: "region_view", region: "dmv" },
  ]);
  assert.deepEqual(searches, [{ term: "dosa", zero: true }]);
  assert.deepEqual(cleanBatch("junk", isRegion), { events: [], searches: [] });
  assert.equal(cleanBatch({ events: Array(500).fill({ event: "page_view" }) }, isRegion).events.length, MAX_BATCH);
});

test("bots are recognised", () => {
  assert.ok(looksLikeBot(null));
  assert.ok(looksLikeBot("Mozilla/5.0 (compatible; Googlebot/2.1)"));
  assert.ok(!looksLikeBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"));
});
