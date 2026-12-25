import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { Client } from "@neondatabase/serverless";
import { neonStore, type Store } from "../../lib/chat/store";
import { FAKE_DATABASE_URL, freshDatabase, PG_PORT, syntheticRestaurant, useLocalNeon } from "./local-neon";

describe("store against a real Postgres", { skip: !PG_PORT && "set CHAT_TEST_PG_PORT", concurrency: false }, () => {
  let db: Client;
  let store: Store;
  const id = "TEST_place_saffron_01";
  const count = async (table: string) => Number((await db.query(`SELECT count(*) AS n FROM ${table}`)).rows[0].n);
  const page = (url: string, content = "Buffet served daily.") => ({ url, title: "Menu", content });

  before(async () => {
    useLocalNeon("chat_test_store");
    db = await freshDatabase([
      syntheticRestaurant(),
      syntheticRestaurant({ place_id: "TEST_place_tandoor_02", name: "Tandoor Test House", buffet_score: 50,
        address: "2 Sample Street, Mockton, NJ 07000, USA", state: "NJ" }),
      syntheticRestaurant({ place_id: "TEST_place_closed_03", name: "Closed Test Cafe", active: false }),
    ]);
    store = neonStore(FAKE_DATABASE_URL);
  });
  after(async () => {
    await db?.end();
  });

  test("reads listings, and only active ones", async () => {
    const listing = await store.getListing(id);
    assert.equal(listing?.name, "Saffron Test Kitchen");
    assert.equal(listing?.hours?.length, 7);
    assert.equal(listing?.rating, 4.4);
    assert.equal(await store.getListing("TEST_place_closed_03"), null);
    assert.equal(await store.getListing("TEST_place_nobody_99"), null);
  });

  test("matches general questions against name and address", async () => {
    const names = async (patterns: string[]) => (await store.findListings(patterns, 8)).map(r => r.name);
    assert.deepEqual(await names(["%mockton%"]), ["Tandoor Test House"]);
    assert.deepEqual(await names(["%test%"]), ["Saffron Test Kitchen", "Tandoor Test House"]);
    assert.deepEqual(await names(["%tandoor%", "%test%"]), ["Tandoor Test House", "Saffron Test Kitchen"]);
    assert.deepEqual(await names([]), []);
    assert.deepEqual(await names(['%"}{,\\%']), []);
  });

  test("keeps website facts until they expire and replaces them on the next read", async () => {
    await store.saveAnswer(id, "k0", "old answer", [], new Date(Date.now() + 86_400_000).toISOString());
    await store.saveFacts(id, "website", [page("http://saffron.example/"), page("http://saffron.example/menu")], 14);
    assert.equal((await store.getFacts(id)).length, 2);
    assert.equal(await store.getAnswer(id, "k0"), null, "new facts drop answers written from old ones");

    await store.saveFacts(id, "search", [page("http://other.example/review")], 1);
    await store.saveFacts(id, "website", [page("http://saffron.example/", "New prices.")], 14);
    const facts = await store.getFacts(id);
    assert.deepEqual(facts.map(f => [f.source_type, f.url]), [
      ["website", "http://saffron.example/"],
      ["search", "http://other.example/review"],
    ]);
    assert.equal(facts[0].content, "New prices.");
    assert.ok(Date.parse(facts[0].expires_at) - Date.parse(facts[0].fetched_at) > 13 * 86_400_000);

    await db.query("UPDATE restaurant_facts SET expires_at = now() - interval '1 second'");
    assert.deepEqual(await store.getFacts(id), []);
  });

  test("lets one caller fetch, shows it as busy, and frees it later", async () => {
    const claim = () => store.claimLookup(id, "website", "", 24);
    const results = await Promise.all([claim(), claim(), claim(), claim()]);
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await store.lookupBusy(id, "website", ""), true);
    await store.finishLookup(id, "website", "");
    assert.equal(await store.lookupBusy(id, "website", ""), false);
    assert.equal(await claim(), false, "still held after a failed read");
    await store.finishLookup(id, "website", "", 14);
    const { rows } = await db.query("SELECT retry_after > now() + interval '13 days' AS held FROM restaurant_lookups");
    assert.equal(rows[0].held, true);
    await db.query("UPDATE restaurant_lookups SET retry_after = now()");
    assert.equal(await claim(), true);
    await store.releaseLookup(id, "website", "");
    assert.equal(await count("restaurant_lookups"), 0);
  });

  test("counts every bucket or none, also under concurrency", async () => {
    const day = { id: "model:day:x", max: 5, keepDays: 1 };
    const month = { id: "model:month:x", max: 100, keepDays: 40 };
    const results = await Promise.all(Array.from({ length: 20 }, () => store.takeBudget([day, month])));
    assert.equal(results.filter(Boolean).length, 5);
    const { rows } = await db.query("SELECT id, calls FROM chat_usage ORDER BY id");
    assert.deepEqual(rows, [{ id: "model:day:x", calls: 5 }, { id: "model:month:x", calls: 5 }]);

    assert.equal(await store.takeBudget([{ id: "off", max: 0, keepDays: 1 }]), false, "0 switches it off");
    assert.equal(await count("chat_usage"), 2);

    await db.query("UPDATE chat_usage SET expires_at = now() WHERE id = 'model:day:x'");
    assert.equal(await store.takeBudget([day, month]), true, "expired counters start again");
  });

  test("returns saved answers until they expire, never past their facts", async () => {
    const sources = [{ label: "saffron.example", url: "http://saffron.example/" }];
    await store.saveAnswer(id, "k1", "Yes, on weekends.", sources, new Date(Date.now() + 60_000).toISOString());
    assert.deepEqual(await store.getAnswer(id, "k1"), { answer: "Yes, on weekends.", sources });
    const { rows } = await db.query("SELECT expires_at < now() + interval '2 minutes' AS capped FROM chat_answers");
    assert.equal(rows[0].capped, true);
    await store.saveAnswer(id, "k1", "stale", sources, new Date(Date.now() - 1000).toISOString());
    assert.equal(await store.getAnswer(id, "k1"), null);
  });

  test("an unreachable database makes budget claims throw, so nothing is spent", async () => {
    await db.query("ALTER TABLE chat_usage RENAME TO chat_usage_gone");
    await assert.rejects(store.takeBudget([{ id: "x", max: 5, keepDays: 1 }]));
    await db.query("ALTER TABLE chat_usage_gone RENAME TO chat_usage");
  });
});
