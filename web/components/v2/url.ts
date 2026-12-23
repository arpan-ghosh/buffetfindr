"use client";

// The finder keeps what the visitor is looking at in the address bar, so the Back button closes
// a restaurant or returns to the metro list instead of leaving the site.
import { useSyncExternalStore } from "react";

const CHANGED = "bf-v2-url";

export type Patch = Record<string, string | null>;

export function go(patch: Patch, replace = false) {
  const url = new URL(window.location.href);
  for (const [k, v] of Object.entries(patch)) if (v === null) url.searchParams.delete(k); else url.searchParams.set(k, v);
  const next = url.pathname + url.search;
  if (next === window.location.pathname + window.location.search) return;
  window.history[replace ? "replaceState" : "pushState"](null, "", next);
  window.dispatchEvent(new Event(CHANGED));
}

/** The query string, or null while rendering on the server. */
export function useSearch(): string | null {
  return useSyncExternalStore(
    cb => {
      window.addEventListener("popstate", cb); window.addEventListener(CHANGED, cb);
      return () => { window.removeEventListener("popstate", cb); window.removeEventListener(CHANGED, cb); };
    },
    () => window.location.search,
    () => null,
  );
}
