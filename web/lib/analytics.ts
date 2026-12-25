// Custom events for Vercel Web Analytics. Vercel records these only on Pro and Enterprise
// plans (Hobby ignores them), and Pro allows 2 properties per event — keep it to 2.
// Custom events do not change the bounce rate. Clicks and searches are also counted in our own
// database for the admin dashboard (lib/record-event.ts).

import { useCallback, useEffect, useRef } from "react";
import { track } from "@vercel/analytics";
import { recordEvent, recordSearch } from "@/lib/record-event";
import { safeQuery } from "@/lib/site-events";
import { cityFromAddress } from "@/lib/utils";

export type OutboundAction = "directions" | "phone" | "website";

export interface OutboundTarget {
  restaurantId: string;
  address?: string | null;
  state?: string | null;
}

export function trackOutbound(action: OutboundAction, { restaurantId, address, state }: OutboundTarget) {
  const city = [cityFromAddress(address ?? ""), state].filter(Boolean).join(", "); // "Houston, TX"
  track(`outbound_${action}_clicked`, { restaurant_id: restaurantId, city: city || null });
  recordEvent({ event: `click_${action}`, place: restaurantId });
}

// ── Filters ───────────────────────────────────────────────────────────────────

const FILTER_DEBOUNCE_MS = 1000;
const filterTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Records that a filter was turned on or changed. Pass "" or false for "back to the
 * default", which records nothing; flipping a filter on and off again quickly doesn't either.
 */
export function trackFilter(filter: string, value: string | boolean) {
  clearTimeout(filterTimers.get(filter));
  if (value === "" || value === false) return;
  filterTimers.set(filter, setTimeout(() => track("filter_applied", { filter, value }), FILTER_DEBOUNCE_MS));
}

// ── Searches ──────────────────────────────────────────────────────────────────

const SEARCH_DEBOUNCE_MS = 1200;
const MIN_SEARCH_LENGTH = 3;

/**
 * Records a text search once the user stops typing: `search_submitted` with the number of
 * matches, and for no matches `zero_results_found` with the search text, to show which
 * places people look for that we don't cover. Our own daily counts also keep the words.
 *
 * @param results    matches for `query`, or null while they are still loading
 * @param scope      which search box (and region) was used
 * @param reportZero false when other filters could be the reason for an empty result
 */
export function useTrackSearch(query: string, results: number | null, scope: string, reportZero = true) {
  const pending = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastSent = useRef("");

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const send = pending.current;
    pending.current = null;
    send?.();
  }, []);

  useEffect(() => {
    // Cleared in one go (✕ button, closing the picker): the search was finished.
    if (!query) { flush(); return; }
    clearTimeout(timer.current);
    pending.current = null;
    const term = query.trim();
    if (term.length < MIN_SEARCH_LENGTH || results === null) return;
    pending.current = () => {
      const key = `${scope}|${term.toLowerCase()}`;
      if (key === lastSent.current) return;
      lastSent.current = key;
      track("search_submitted", { scope, results });
      recordSearch(term, results === 0 && reportZero);
      if (results === 0 && reportZero) track("zero_results_found", { scope, query: safeQuery(term) });
    };
    timer.current = setTimeout(flush, SEARCH_DEBOUNCE_MS);
  }, [query, results, scope, reportZero, flush]);

  // Leaving the page also finishes the search.
  useEffect(() => flush, [flush]);
}
