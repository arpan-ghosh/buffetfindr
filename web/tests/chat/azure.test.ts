import assert from "node:assert/strict";
import { afterEach, describe, mock, test } from "node:test";
import { accessToken, azureConfig, chatBody, serverEvents, streamChat } from "../../lib/chat/azure";
import { ModelError } from "../../lib/chat/model";

const TENANT = "11111111-1111-1111-1111-111111111111";
const CLIENT = "22222222-2222-2222-2222-222222222222";
const env = {
  CHAT_AZURE_ENDPOINT: "https://example-chat.openai.azure.com",
  CHAT_AZURE_DEPLOYMENT: "gpt-oss-120b",
  CHAT_AZURE_TENANT_ID: TENANT,
  CHAT_AZURE_CLIENT_ID: CLIENT,
};
const config = azureConfig(env)!;
const request = { system: "rules", messages: [{ role: "user" as const, text: "parking?" }] };

/** A streamed body delivered in pieces of `size` bytes. */
function body(text: string, size = 7) {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(bytes.slice(at, (at += size)));
    },
  });
}
const sse = (...events: object[]) => events.map(e => `data: ${JSON.stringify(e)}\r\n\r\n`).join("");
const delta = (delta: object, finish: string | null = null) => ({ choices: [{ delta, finish_reason: finish }] });
const all = async (source: AsyncIterable<string>) => {
  let out = "";
  for await (const chunk of source) out += chunk;
  return out;
};
const respond = (make: () => Response) => mock.method(globalThis, "fetch", async () => make());

afterEach(() => mock.restoreAll());

describe("settings", () => {
  test("need every value, well formed", () => {
    for (const missing of Object.keys(env)) assert.equal(azureConfig({ ...env, [missing]: "" }), null, missing);
    assert.equal(azureConfig({ ...env, CHAT_AZURE_TENANT_ID: "common" }), null);
  });

  test("only send tokens to Azure model hosts", () => {
    for (const endpoint of [
      "http://example.openai.azure.com", "https://openai.azure.com.evil.example", "https://evil.example",
      "https://a.openai.azure.com:444", "https://a.openai.azure.com/elsewhere", "https://u@a.openai.azure.com",
    ]) assert.equal(azureConfig({ ...env, CHAT_AZURE_ENDPOINT: endpoint }), null, endpoint);
    assert.equal(azureConfig({ ...env, CHAT_AZURE_ENDPOINT: "https://a.services.ai.azure.com/" })?.endpoint,
      "https://a.services.ai.azure.com");
  });

  test("keep reasoning short for the model in use", () => {
    assert.equal(config.reasoningEffort, "low");
    assert.equal(azureConfig({ ...env, CHAT_AZURE_DEPLOYMENT: "gpt-6-luna" })!.reasoningEffort, "none");
    assert.equal(azureConfig({ ...env, CHAT_AZURE_DEPLOYMENT: "other" })!.reasoningEffort, "");
    assert.equal(azureConfig({ ...env, CHAT_REASONING_EFFORT: "" })!.reasoningEffort, "");
    assert.equal("reasoning_effort" in chatBody({ ...config, reasoningEffort: "" }, request), false);
  });
});

test("signs in with the Vercel token, not a secret, and reuses the Azure token", async () => {
  const calls: [string, URLSearchParams][] = [];
  mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    calls.push([url, init.body as URLSearchParams]);
    return Response.json({ access_token: "azure-token", expires_in: 3600 });
  });
  assert.equal(await accessToken(config, "vercel-oidc"), "azure-token");
  assert.equal(await accessToken(config, "vercel-oidc"), "azure-token");
  assert.equal(calls.length, 1);
  const [url, sent] = calls[0];
  assert.equal(url, `https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/token`);
  assert.equal(sent.get("client_assertion"), "vercel-oidc");
  assert.equal(sent.get("client_assertion_type"), "urn:ietf:params:oauth:client-assertion-type:jwt-bearer");
  assert.equal(sent.get("scope"), "https://ai.azure.com/.default");
  assert.equal(sent.has("client_secret"), false);
});

test("a refused sign-in reports codes only", async () => {
  respond(() => Response.json({ error: "invalid_client", error_codes: [700213], error_description: CLIENT }, { status: 401 }));
  await assert.rejects(accessToken({ ...config, clientId: TENANT }, "x"), (e: Error) => {
    assert.match(e.message, /401 invalid_client 700213/);
    assert.equal(e.message.includes(CLIENT), false);
    return true;
  });
});

describe("streaming", () => {
  test("sends a capped request and yields the answer, not the reasoning", async () => {
    let sent: { url: string; init: RequestInit } | undefined;
    mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      sent = { url, init };
      return new Response(body(
        sse({ choices: [], prompt_filter_results: [] }, delta({ role: "assistant" }),
          delta({ reasoning_content: "thinking" }), delta({ content: "Parking is " }), delta({ content: "free — ok." }),
          delta({}, "stop"), { choices: [], usage: { prompt_tokens: 10, completion_tokens: 5 } }) + "data: [DONE]\n\n",
        3,
      ));
    });
    assert.equal(await all(streamChat(config, "tok", request)), "Parking is free — ok.");
    assert.equal(sent!.url, "https://example-chat.openai.azure.com/openai/v1/chat/completions");
    assert.equal((sent!.init.headers as Record<string, string>).Authorization, "Bearer tok");
    const payload = JSON.parse(String(sent!.init.body));
    assert.equal(payload.model, "gpt-oss-120b");
    assert.equal(payload.max_completion_tokens, 700);
    assert.equal(payload.stream, true);
    assert.deepEqual(payload.messages[0], { role: "system", content: "rules" });
  });

  for (const [name, stream, kind] of [
    ["cut off at the token limit", sse(delta({ content: "Part" }), delta({}, "length")) + "data: [DONE]\n\n", "failed"],
    ["stopped by the content filter", sse(delta({}, "content_filter")) + "data: [DONE]\n\n", "refused"],
    ["dropped mid-way", sse(delta({ content: "Part" })), "failed"],
    ["carrying an error", sse({ error: { code: "oops" } }), "failed"],
  ] as const) {
    test(`fails when the answer is ${name}`, async () => {
      respond(() => new Response(body(stream)));
      await assert.rejects(all(streamChat(config, "tok", request)), (e: ModelError) => e.kind === kind);
    });
  }

  for (const [status, code, kind] of [[429, "rate_limit_exceeded", "busy"], [400, "content_filter", "refused"],
    [401, "unauthorized", "failed"]] as const) {
    test(`reports HTTP ${status} as ${kind}`, async () => {
      respond(() => Response.json({ error: { code, message: "no" } }, { status }));
      await assert.rejects(all(streamChat(config, "tok", request)), (e: ModelError) => e.kind === kind);
    });
  }

  test("stops reading when the visitor leaves", async () => {
    let cancelled = false;
    const source = new ReadableStream<Uint8Array>({
      pull: c => c.enqueue(new TextEncoder().encode(sse(delta({ content: "more " })))),
      cancel: () => void (cancelled = true),
    });
    for await (const _ of serverEvents(source)) break;
    assert.equal(cancelled, true);
  });
});
