// POST /api/chat  { question, place_id?, history? }  ->  the answer, streamed as plain text
// POST /api/chat  { warm: true, place_id }           ->  204; reads the restaurant's website
//                                                        into the knowledge store if needed
//
// Spending: every paid step is counted in the database before it happens (lib/chat/answer.ts).
// If the database, the Azure settings or a counter is unavailable, nothing is spent.
import { createHmac } from "node:crypto";
import { answerQuestion, warm, type Deps } from "@/lib/chat/answer";
import { accessToken, azureConfig, streamChat } from "@/lib/chat/azure";
import { limits, MAX_HISTORY, MAX_HISTORY_CHARS, MAX_QUESTION } from "@/lib/chat/config";
import { ModelError } from "@/lib/chat/model";
import { searchProvider } from "@/lib/chat/search";
import { neonStore } from "@/lib/chat/store";
import type { ChatSource, Turn } from "@/lib/chat/types";
import { readSite } from "@/lib/chat/website";

export const runtime = "nodejs";
export const maxDuration = 60;

const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,255}$/;
const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|whatsapp|bingpreview|headlesschrome|phantomjs|lighthouse|pingdom|uptime|python|go-http-client|scrapy|wget|curl/i;
const MAX_BODY = 8_000;
const PER_MINUTE = { ask: 8, warm: 20 };

// Both are per server instance: a backstop, not the real limit.
const hits = new Map<string, number[]>();
const spent = new Map<string, number>(); // visitors over their daily cap, to spare the database

function tooMany(key: string, max: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter(t => now - t < 60_000);
  recent.push(now);
  if (hits.size > 5000) hits.clear();
  hits.set(key, recent);
  return recent.length > max;
}

function fail(status: number, error: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Browsers send Origin on every POST, so a request without it is not from our pages. */
function sameSite(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  try {
    return new URL(request.headers.get("origin") ?? "").host === request.headers.get("host");
  } catch {
    return false;
  }
}

function history(raw: unknown): Turn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(-MAX_HISTORY)
    .filter(t => (t?.role === "user" || t?.role === "assistant") && typeof t.text === "string")
    .map(t => ({ role: t.role, text: (t.text as string).slice(0, MAX_HISTORY_CHARS) }));
}

/** Streams the answer; the sources travel in a header, which is sent first. */
function streamed(text: AsyncIterable<string>, sources: ChatSource[]) {
  const iterator = text[Symbol.asyncIterator]();
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await iterator.next();
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(next.value));
      } catch (error) {
        console.error("[chat] stream failed:", (error as Error)?.message);
        controller.error(error);
      }
    },
    async cancel() {
      await iterator.return?.();
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Chat-Sources": Buffer.from(JSON.stringify(sources.slice(0, 4))).toString("base64"),
    },
  });
}

export async function POST(request: Request) {
  if (!sameSite(request)) return fail(403, "Ask from buffetfindr.com.");
  const agent = request.headers.get("user-agent") ?? "";
  if (!agent || BOT_UA_RE.test(agent)) return fail(403, "Automated requests aren't served.");

  const raw = await request.text().catch(() => "");
  if (raw.length > MAX_BODY) return fail(413, "That's too long.");
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) ?? {};
  } catch {
    return fail(400, "Send JSON with a question.");
  }

  const warming = body.warm === true;
  const placeId = body.place_id;
  if (placeId != null && !(typeof placeId === "string" && PLACE_ID_RE.test(placeId))) {
    return fail(400, "Invalid place_id.");
  }
  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (warming && !placeId) return fail(400, "Invalid place_id.");
  if (!warming && !question) return fail(400, "Ask a question.");
  if (question.length > MAX_QUESTION) return fail(400, `Keep it under ${MAX_QUESTION} characters.`);

  // On Vercel x-forwarded-for is set by the platform, not the client.
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const kind = warming ? "warm" : "ask";
  if (tooMany(`${kind}:${ip}`, PER_MINUTE[kind])) return fail(429, "Slow down a little and try again in a minute.");

  const databaseUrl = process.env.DATABASE_URL;
  const azure = azureConfig();
  if (!databaseUrl || !azure) {
    return fail(503, "Chat isn't switched on yet.");
  }

  try {
    const store = neonStore(databaseUrl);
    const caps = limits();

    // Per visitor per day, counted in the database under a fingerprint that changes daily.
    const day = new Date().toISOString().slice(0, 10);
    const visitor = createHmac("sha256", databaseUrl).update(`${day}|${ip}`).digest("hex").slice(0, 24);
    const bucket = `${kind}:ip:${day}:${visitor}`;
    const max = warming ? caps.visitorWarms : caps.visitorQuestions;
    if ((spent.get(bucket) ?? 0) > Date.now() || !(await store.takeBudget([{ id: bucket, max, keepDays: 2 }]))) {
      if (spent.size > 5000) spent.clear();
      spent.set(bucket, Date.now() + 10 * 60_000);
      return fail(429, "You've reached today's chat limit. Try again tomorrow.");
    }

    const oidc = request.headers.get("x-vercel-oidc-token") || process.env.VERCEL_OIDC_TOKEN || "";
    const deps: Deps = {
      store,
      model: async function* (modelRequest) {
        yield* streamChat(azure, await accessToken(azure, oidc), modelRequest, request.signal);
      },
      readSite,
      search: searchProvider(),
      limits: caps,
    };

    if (warming) {
      await warm(deps, placeId as string);
      return new Response(null, { status: 204 });
    }

    const reply = await answerQuestion(deps, {
      placeId: (placeId as string | undefined) || undefined,
      question,
      history: history(body.history),
    });
    if (reply.status === "limit") {
      return fail(429, "Chat has reached its question limit for now. Please try again later.");
    }
    if (reply.status === "unknown") return fail(404, "Restaurant not found.");
    return streamed(reply.text, reply.sources);
  } catch (error) {
    console.error("[chat] failed:", (error as Error)?.name, (error as Error)?.message);
    if (error instanceof ModelError && error.kind === "busy") return fail(429, "Chat is busy. Try again in a minute.");
    if (error instanceof ModelError && error.kind === "refused") return fail(400, "I can't help with that one.");
    return fail(502, "Chat isn't available right now. Try again in a moment.");
  }
}
