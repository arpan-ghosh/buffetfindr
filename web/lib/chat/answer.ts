// How a question is answered:
//   1. a saved answer, if this question was already answered from web text;
//   2. otherwise the listing plus what the knowledge store holds, sent to the model;
//   3. only if the model says that isn't enough: read the restaurant's website (or
//      search), save it, and ask once more.
// Every model call, website read and search is counted in the database first.
import { createHash } from "node:crypto";
import { cityFromAddress, todayName } from "@/lib/utils";
import type { CallModel } from "./bedrock";
import { SITE_FACT_DAYS, SITE_RETRY_HOURS, type Limits } from "./config";
import { LOOKUP, listingText, messages, pageText, systemPrompt, untrusted } from "./prompt";
import type { SearchProvider } from "./search";
import type { Bucket, Store } from "./store";
import type { ChatSource, Fact, Listing, Page, SourceType, Turn } from "./types";
import { fetchableUrl, isReadableSite } from "./website";

export interface Deps {
  store: Store;
  model: CallModel;
  readSite: (website: string) => Promise<Page[]>;
  search: SearchProvider | null;
  limits: Limits;
  now?: () => Date;
  /** How often to look for another request's website read to finish. */
  pollMs?: number;
}

export interface Question {
  placeId?: string;
  question: string;
  history: Turn[];
}

export type Reply =
  | { status: "ok"; text: AsyncIterable<string>; sources: ChatSource[] }
  | { status: "limit" }
  | { status: "unknown" };

export const NOT_FOUND =
  "I couldn't find that in the listing or on the restaurant's website. Calling the restaurant is the best way to check.";
export const NO_MATCH =
  "Tell me a restaurant or a city, for example “buffets in Rockville”, or open a restaurant on the map and ask about it there.";
export const EMPTY = "I couldn't put an answer together. Try asking another way.";

const LISTING_SOURCE: ChatSource = { label: "BuffetFindr listing (Google Maps data)" };

// ── Small helpers ────────────────────────────────────────────────────────────

const hash = (text: string) => createHash("sha256").update(text).digest("hex").slice(0, 32);
/** Only case, spacing and closing punctuation are ignored. Ignoring anything more would let
 *  hidden text in one visitor's question shape the saved answer another visitor gets. */
const cacheKey = (question: string) =>
  hash(question.toLowerCase().replace(/\s+/g, " ").trim().replace(/[\s?.!]+$/, ""));
/** Answers to these are wrong by next week. */
const TIMELY = /\b(today|tonight|tomorrow|yesterday|now|currently|this (week|weekend|morning|afternoon|evening))\b/i;
const plain = (text: string) => text.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function buckets(name: string, daily: number, monthly: number, now: Date): Bucket[] {
  const today = now.toISOString().slice(0, 10);
  return [
    { id: `${name}:day:${today}`, max: daily, keepDays: 3 },
    { id: `${name}:month:${today.slice(0, 7)}`, max: monthly, keepDays: 40 },
  ];
}

const STOPWORDS = new Set(
  ("the and for are was does did can could would should you they this that these those what which where when who how " +
    "why any some best good great near nearby around close open closed opens closes today tonight tomorrow now indian " +
    "buffet buffets restaurant restaurants food place places lunch dinner brunch weekend weekends weekday weekdays " +
    "sunday monday tuesday wednesday thursday friday saturday has have having with there their please tell about show " +
    "find list serve serves price prices cost much many vegan vegetarian halal parking options option its them one").split(" "),
);

/** The words of a general question worth matching against names and addresses. */
export function keywords(question: string): string[] {
  const words = plain(question).split(" ").filter(w => w.length >= 3 && !STOPWORDS.has(w));
  return [...new Set(words)].slice(0, 6);
}

const GENERIC = /\b(indian|cuisine|restaurant|kitchen|grill|bar|cafe|buffet|house|the|of|and|sweets|bistro)\b/g;

/** The one listing whose name the question spells out, if there is exactly one. */
export function namedIn(question: string, rows: Listing[]): Listing | null {
  const asked = ` ${plain(question)} `;
  const hits = rows.filter(row => {
    const full = plain(row.name.split(/\s[|–-]\s|[|(]/)[0]); // names often carry a tagline
    const core = full.replace(GENERIC, " ").replace(/\s+/g, " ").trim();
    // A "name" that is just the town (Rockville Indian Cuisine) doesn't count.
    return (full.length >= 4 && asked.includes(` ${full} `)) ||
      (core.length >= 5 && !plain(row.address ?? "").includes(core) && asked.includes(` ${core} `));
  });
  return hits.length === 1 ? hits[0] : null;
}

export function searchQuery(listing: Listing, question: string): string {
  const asked = question
    .replace(/\S+@\S+/g, " ") // visitors' email addresses and phone numbers stay here
    .replace(/\+?\d[\d\s().-]{6,}\d/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
  return `"${listing.name}" ${cityFromAddress(listing.address ?? "")} ${asked}`;
}

/** One link per site. */
export function sourcesFrom(pages: Page[]): ChatSource[] {
  const bySite = new Map<string, ChatSource>();
  for (const page of pages) {
    const { hostname, origin } = new URL(page.url);
    const label = hostname.replace(/^www\./, "");
    // The sources travel in a response header, so very long addresses are shortened.
    if (!bySite.has(label)) bySite.set(label, { label, url: page.url.length <= 300 ? page.url : origin });
  }
  return [...bySite.values()];
}

async function* once(text: string) {
  yield text;
}

const fixed = (text: string): Reply => ({ status: "ok", text: once(text), sources: [] });

/** Waits just long enough to see whether the model is asking for a lookup. */
export async function gate(source: AsyncIterable<string>): Promise<{ lookUp: boolean; text: AsyncIterable<string> }> {
  const iterator = source[Symbol.asyncIterator]();
  let head = "";
  let done = false;
  while (!done) {
    const next = await iterator.next();
    if (next.done) done = true;
    else head += next.value;
    // Some hosts of open-weight models send the reasoning inline; visitors never see it.
    head = head.replace(/^\s*<reasoning>[\s\S]*?<\/reasoning>/, "");
    const start = head.replace(/^[\s"'`*_]+/, "");
    if (start.startsWith("<reasoning>") || (start && "<reasoning>".startsWith(start))) continue;
    if (start.length >= LOOKUP.length || !LOOKUP.startsWith(start.toUpperCase())) break;
  }
  if (head.trimStart().startsWith("<reasoning>")) head = ""; // it never finished thinking
  if (head.replace(/^[\s"'`*_]+/, "").toUpperCase().startsWith(LOOKUP)) {
    await iterator.return?.(); // stop the model; there is nothing else to read
    return { lookUp: true, text: once("") };
  }
  async function* text() {
    let said = false;
    if (head.trimStart()) {
      said = true;
      yield head.trimStart();
    }
    if (!done) {
      for await (const chunk of { [Symbol.asyncIterator]: () => iterator }) {
        said ||= !!chunk.trim();
        yield chunk;
      }
    }
    if (!said) yield EMPTY;
  }
  return { lookUp: false, text: text() };
}

/** Passes the answer through and saves it once it has all arrived. */
async function* remember(source: AsyncIterable<string>, save: (answer: string) => Promise<void>) {
  let answer = "";
  for await (const chunk of source) {
    answer += chunk;
    yield chunk;
  }
  if (answer !== EMPTY) {
    await save(answer).catch(error => console.error("[chat] answer not saved:", error?.message));
  }
}

// ── Lookups ──────────────────────────────────────────────────────────────────

function asFacts(pages: Page[], type: SourceType, days: number, now: Date): Fact[] {
  const expires = new Date(now.getTime() + days * 86_400_000).toISOString();
  return pages.map(p => ({ ...p, source_type: type, fetched_at: now.toISOString(), expires_at: expires }));
}

/** Reads the restaurant's website into the store, at most once per restaurant at a time. */
async function readAndSaveSite(deps: Deps, listing: Listing, now: Date): Promise<Fact[]> {
  if (!isReadableSite(listing.website)) return [];
  const { store, limits } = deps;
  const id = listing.place_id;
  // Someone else (often this visitor's own page load) may be reading it right now.
  if (!(await store.claimLookup(id, "website", "", SITE_RETRY_HOURS))) return waitForSite(deps, id);
  if (!(await store.takeBudget(buckets("site", limits.dailySiteReads, limits.monthlySiteReads, now)))) {
    await store.releaseLookup(id, "website", "");
    return [];
  }
  const pages = await deps.readSite(listing.website!).catch(() => [] as Page[]);
  if (pages.length) await store.saveFacts(id, "website", pages, SITE_FACT_DAYS);
  // With nothing read, the claim stays, so a dead site is not retried until tomorrow.
  await store.finishLookup(id, "website", "", pages.length ? SITE_FACT_DAYS : undefined);
  return asFacts(pages, "website", SITE_FACT_DAYS, now);
}

async function waitForSite(deps: Deps, placeId: string): Promise<Fact[]> {
  const pause = deps.pollMs ?? 750;
  for (let i = 0; i < 16 && (await deps.store.lookupBusy(placeId, "website", "")); i++) {
    await new Promise(resolve => setTimeout(resolve, pause));
  }
  return (await deps.store.getFacts(placeId)).filter(f => f.source_type === "website");
}

async function searchFor(deps: Deps, listing: Listing, question: string, now: Date) {
  const { store, limits, search } = deps;
  const nothing = { facts: [] as Fact[], mayKeep: false };
  if (!search) return nothing;
  const id = listing.place_id;
  const query = searchQuery(listing, question);
  const key = hash(plain(query));
  if (!(await store.claimLookup(id, "search", key, SITE_RETRY_HOURS))) return nothing;
  if (!(await store.takeBudget(buckets("search", limits.dailySearches, limits.monthlySearches, now)))) {
    await store.releaseLookup(id, "search", key);
    return nothing;
  }
  const hits = (await search.search(query, AbortSignal.timeout(8_000)).catch(() => [] as Page[]))
    .filter(hit => fetchableUrl(hit.url))
    .slice(0, 5)
    .map(hit => ({ url: hit.url, title: hit.title.slice(0, 150), content: hit.content.slice(0, 600) }));
  const mayKeep = search.keepDays > 0;
  if (mayKeep && hits.length) {
    await store.saveFacts(id, "search", hits, search.keepDays);
    await store.finishLookup(id, "search", key, search.keepDays);
  } else if (!mayKeep) {
    await store.releaseLookup(id, "search", key); // nothing was kept, so it may be asked again
  }
  return { facts: asFacts(hits, "search", Math.max(search.keepDays, 0), now), mayKeep };
}

/** A visitor opened a restaurant: fill the store so a question can be answered from it. */
export async function warm(deps: Deps, placeId: string): Promise<void> {
  const listing = await deps.store.getListing(placeId);
  if (!listing) return;
  const facts = await deps.store.getFacts(placeId);
  if (facts.some(f => f.source_type === "website")) return;
  await readAndSaveSite(deps, listing, deps.now?.() ?? new Date());
}

// ── Answering ────────────────────────────────────────────────────────────────

export async function answerQuestion(deps: Deps, { placeId, question, history }: Question): Promise<Reply> {
  const { store, limits } = deps;
  const now = deps.now?.() ?? new Date();
  const takeCall = () => store.takeBudget(buckets("model", limits.dailyCalls, limits.monthlyCalls, now));

  let listing: Listing | null = null;
  if (placeId) {
    listing = await store.getListing(placeId);
    if (!listing) return { status: "unknown" };
  } else {
    // No restaurant open: find the ones the question (or an earlier one) is about.
    let rows: Listing[] = [];
    const asked = [question, ...history.filter(t => t.role === "user").map(t => t.text).reverse()];
    for (const text of asked) {
      rows = await store.findListings(keywords(text).map(w => `%${w}%`), 8);
      if (rows.length) {
        listing = namedIn(text, rows);
        break;
      }
    }
    if (!listing) {
      if (!rows.length) return fixed(NO_MATCH);
      if (!(await takeCall())) return { status: "limit" };
      const data = rows.map(row => listingText(row, todayName(row.state), true));
      const reply = await gate(
        deps.model({ system: systemPrompt({ canLookUp: false }), messages: messages(data, question, history) }),
      );
      return reply.lookUp ? fixed(NOT_FOUND) : { status: "ok", text: reply.text, sources: [LISTING_SOURCE] };
    }
  }

  const id = listing.place_id;
  // Follow-ups depend on what came before, and "today" questions on when they were asked.
  const key = history.length || TIMELY.test(question) ? null : cacheKey(question);
  if (key) {
    const saved = await store.getAnswer(id, key);
    if (saved) return { status: "ok", text: once(saved.answer), sources: saved.sources };
  }

  const facts = await store.getFacts(id);
  const siteUnread = isReadableSite(listing.website) && !facts.some(f => f.source_type === "website");
  const canLookUp = siteUnread || !!deps.search;

  if (!(await takeCall())) return { status: "limit" };
  const data = [listingText(listing, todayName(listing.state)), ...facts.map(f => pageText(f, f.source_type))];
  const first = await gate(
    deps.model({ system: systemPrompt({ canLookUp }), messages: messages(data, question, history) }),
  );
  if (!first.lookUp) return { status: "ok", text: first.text, sources: [LISTING_SOURCE, ...sourcesFrom(facts)] };
  if (!canLookUp) return fixed(NOT_FOUND);

  let found = siteUnread ? await readAndSaveSite(deps, listing, now) : [];
  let mayKeep = true;
  if (!found.length) ({ facts: found, mayKeep } = await searchFor(deps, listing, question, now));
  if (!found.length) return fixed(NOT_FOUND);

  if (!(await takeCall())) return { status: "limit" };
  // Only web text goes in this time (not the listing), so the answer may be saved without
  // storing Google Places content. Search results also need to know which place is meant.
  const about = [`Today is ${todayName(listing.state)}.`];
  if (found.some(f => f.source_type === "search")) {
    about.push(untrusted(`Restaurant: ${listing.name}, ${cityFromAddress(listing.address ?? "")}`));
  }
  const second = await gate(
    deps.model({
      system: systemPrompt({ canLookUp: false }),
      messages: messages([about.join("\n"), ...found.map(f => pageText(f, f.source_type))], question, history),
    }),
  );
  if (second.lookUp) return fixed(NOT_FOUND);

  const sources = sourcesFrom(found);
  if (!key || !mayKeep) return { status: "ok", text: second.text, sources };
  const notAfter = found.map(f => f.expires_at).sort()[0];
  return { status: "ok", text: remember(second.text, a => store.saveAnswer(id, key, a, sources, notAfter)), sources };
}
