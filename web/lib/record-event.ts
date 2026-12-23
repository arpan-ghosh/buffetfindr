import { isInternalBrowser } from "@/lib/internal";
import { MAX_BATCH, safeQuery, type EventBatch, type EventItem } from "@/lib/site-events";

// Counts are collected in memory and sent in one request when the visitor leaves or switches
// away, so pages never wait for them and a visit usually costs one database write.

let queue: EventBatch = { events: [], searches: [] };
let listening = false;

function flush() {
  if (!queue.events.length && !queue.searches.length) return;
  const body = JSON.stringify(queue);
  queue = { events: [], searches: [] };
  try {
    if (navigator.sendBeacon?.("/api/events", body)) return;
    void fetch("/api/events", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    // Losing a count is fine; breaking the page is not.
  }
}

const hidden = () =>
  typeof window === "undefined" || window.location.pathname.startsWith("/admin") || isInternalBrowser();

function afterAdd() {
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
    window.addEventListener("pagehide", flush);
  }
  if (queue.events.length >= MAX_BATCH - 2) flush(); // a search adds up to two events
}

export function recordEvent(item: EventItem) {
  if (hidden()) return;
  queue.events.push(item);
  afterAdd();
}

/** Counts a finished search. The words are added only if `safeQuery` allows them. */
export function recordSearch(text: string, zero: boolean) {
  if (hidden()) return;
  queue.events.push({ event: "search" });
  if (zero) queue.events.push({ event: "search_zero" });
  const term = safeQuery(text);
  if (term) queue.searches.push({ term, zero });
  afterAdd();
}
