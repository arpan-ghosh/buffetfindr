// How long answers are kept. Pages and lists are also refreshed by every deployment, and
// admin changes purge them by tag. Route `revalidate` values must be literals, so the pages
// repeat this number.
import { unstable_cache } from "next/cache";

export const THIRTY_DAYS = 2_592_000;
export const RESTAURANTS_TAG = "restaurants";
export const SPONSORED_TAG = "sponsored";

/** For answers worth keeping in both the browser and Vercel's CDN. Never put on errors. */
export const CACHE_30_DAYS = {
  "Cache-Control": `public, max-age=${THIRTY_DAYS}`,
  "CDN-Cache-Control": `public, max-age=${THIRTY_DAYS}`,
};

/** For a page built from the backup files because the database failed: keeps it only a
 *  minute, so live data comes back once the database does. */
export const keepBriefly = unstable_cache(async () => null, ["db-fallback"], { revalidate: 60 });
