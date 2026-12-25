// Web search beyond the restaurant's own website. No provider has been chosen: each needs
// an account and costs money per search, and each has its own rules about keeping results.
import type { Page } from "./types";

export interface SearchProvider {
  name: string;
  /** Days its terms let us keep results in the knowledge store; 0 = use once, keep nothing. */
  keepDays: number;
  /** `content` of each hit is the provider's snippet. */
  search(query: string, signal: AbortSignal): Promise<Page[]>;
}

/** Return a provider here to switch search on. The caps in config.ts already apply to it. */
export function searchProvider(): SearchProvider | null {
  return null;
}
