// The API route end to end: real SQL against local Postgres, Azure faked at `fetch`.
import assert from "node:assert/strict";
import { after, before, describe, mock, test } from "node:test";
import type { Client } from "@neondatabase/serverless";
import { POST } from "../../app/api/chat/route";
import { FAKE_DATABASE_URL, freshDatabase, PG_PORT, syntheticRestaurant, useLocalNeon } from "./local-neon";

const id = "TEST_place_saffron_01";
const BROWSER = "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/140 Safari/537.36";
let modelCalls = 0;
let modelStatus = 200;
let visitor = 0;

/** Stands in for Entra ID and the model; anything else unexpected is an error.
 *  (Database queries don't come through here: useLocalNeon gives the driver its own fetch.) */
function fakeAzure(url: string | URL | Request) {
  const host = new URL(String(url)).hostname;
  if (host === "login.microsoftonline.com") return Response.json({ access_token: "t", expires_in: 3600 });
  if (host === "test-chat.openai.azure.com") {
    modelCalls++;
    if (modelStatus !== 200) return Response.json({ error: { code: "x" } }, { status: modelStatus });
    const event = { choices: [{ delta: { content: "They open at 11." }, finish_reason: "stop" }] };
    return new Response(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`);
  }
  throw new Error(`unexpected request to ${host}`);
}

function call(body: unknown, headers: Record<string, string> = {}) {
  return POST(new Request("https://www.buffetfindr.com/api/chat", {
    method: "POST",
    headers: {
      host: "www.buffetfindr.com",
      origin: "https://www.buffetfindr.com",
      "user-agent": BROWSER,
      "x-forwarded-for": `203.0.113.${++visitor % 250}`,
      "x-vercel-oidc-token": "oidc",
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));
}
const ask = (over: object = {}, headers?: Record<string, string>) => call({ place_id: id, question: "Hours?", ...over }, headers);

describe("POST /api/chat", { skip: !PG_PORT && "set CHAT_TEST_PG_PORT", concurrency: false }, () => {
  let db: Client;
  const settings = {
    DATABASE_URL: FAKE_DATABASE_URL,
    CHAT_AZURE_ENDPOINT: "https://test-chat.openai.azure.com",
    CHAT_AZURE_DEPLOYMENT: "gpt-oss-120b",
    CHAT_AZURE_TENANT_ID: "11111111-1111-1111-1111-111111111111",
    CHAT_AZURE_CLIENT_ID: "22222222-2222-2222-2222-222222222222",
  };
  const calls = async (like: string) =>
    Number((await db.query(`SELECT coalesce(sum(calls),0) AS n FROM chat_usage WHERE id LIKE '${like}'`)).rows[0].n);

  before(async () => {
    useLocalNeon("chat_test_route");
    Object.assign(process.env, settings);
    db = await freshDatabase([syntheticRestaurant({ website: null })]);
    mock.method(globalThis, "fetch", async (url: string | URL | Request) => fakeAzure(url));
    mock.method(console, "error", () => {});
  });
  after(async () => {
    mock.restoreAll();
    for (const key of Object.keys(settings)) delete process.env[key];
    await db?.end();
  });
  test("streams an answer with its source, uncached", async () => {
    const res = await ask();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("content-type"), "text/plain; charset=utf-8");
    assert.equal(await res.text(), "They open at 11.");
    const sources = JSON.parse(Buffer.from(res.headers.get("x-chat-sources")!, "base64").toString());
    assert.match(sources[0].label, /BuffetFindr listing/);
    assert.equal(await calls("model:day:%"), 1);
    assert.equal(await calls("ask:ip:%"), 1);
  });

  test("stores no IP address and no question", async () => {
    const dump = JSON.stringify((await db.query("SELECT * FROM chat_usage")).rows);
    assert.doesNotMatch(dump, /203\.0\.113|Hours/);
  });

  test("turns away other sites, scripts and bad input without spending", async () => {
    const before = await calls("%");
    const status = async (promise: Promise<Response>) => (await promise).status;
    assert.equal(await status(ask({}, { origin: "https://evil.example" })), 403);
    assert.equal(await status(ask({}, { origin: "" })), 403);
    assert.equal(await status(ask({}, { "sec-fetch-site": "cross-site" })), 403);
    assert.equal(await status(ask({}, { "user-agent": "curl/8.4" })), 403);
    assert.equal(await status(ask({}, { "user-agent": "" })), 403);
    assert.equal(await status(call("{not json")), 400);
    assert.equal(await status(call("x".repeat(9000))), 413);
    assert.equal(await status(ask({ question: "" })), 400);
    assert.equal(await status(ask({ question: "a".repeat(301) })), 400);
    assert.equal(await status(ask({ place_id: "../../etc" })), 400);
    assert.equal(await status(call({ warm: true })), 400);
    assert.equal(await calls("%"), before);
    assert.equal(modelCalls, 1);
    assert.equal(await status(ask({ place_id: "TEST_place_nobody_99" })), 404);
    assert.equal(modelCalls, 1);
  });

  test("warming a restaurant calls no model", async () => {
    const res = await call({ warm: true, place_id: id });
    assert.equal(res.status, 204);
    assert.equal(modelCalls, 1);
  });

  test("limits one visitor per minute and per day", async () => {
    const same = { "x-forwarded-for": "198.51.100.7" };
    const statuses = [];
    for (let i = 0; i < 9; i++) statuses.push((await ask({}, same)).status);
    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 200, 200, 200, 429]);

    process.env.CHAT_VISITOR_DAILY_QUESTIONS = "1";
    const other = { "x-forwarded-for": "198.51.100.8" };
    assert.equal((await ask({}, other)).status, 200);
    const spentBefore = modelCalls;
    const refused = await ask({}, other);
    assert.equal(refused.status, 429);
    assert.match((await refused.json()).error, /today's chat limit/);
    assert.equal(modelCalls, spentBefore);
    delete process.env.CHAT_VISITOR_DAILY_QUESTIONS;
  });

  test("stops at the site-wide cap", async () => {
    process.env.CHAT_DAILY_CALLS = "0";
    const before = modelCalls;
    const res = await ask();
    assert.equal(res.status, 429);
    assert.equal(modelCalls, before);
    delete process.env.CHAT_DAILY_CALLS;
  });

  test("passes on model trouble without details", async () => {
    modelStatus = 429;
    assert.match((await (await ask()).json()).error, /busy/);
    modelStatus = 500;
    const res = await ask();
    assert.equal(res.status, 502);
    assert.doesNotMatch(await res.text(), /Azure|500/);
    modelStatus = 200;
  });

  test("is off without Azure settings, and spends nothing without its tables", async () => {
    process.env.CHAT_AZURE_CLIENT_ID = "";
    assert.equal((await ask()).status, 503);
    process.env.CHAT_AZURE_CLIENT_ID = settings.CHAT_AZURE_CLIENT_ID;

    await db.query("ALTER TABLE chat_usage RENAME TO chat_usage_gone");
    const before = modelCalls;
    assert.equal((await ask()).status, 502);
    assert.equal(modelCalls, before);
    await db.query("ALTER TABLE chat_usage_gone RENAME TO chat_usage");
  });
});
