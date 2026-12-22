// How long answers are kept. Pages and lists are also refreshed by every deployment, and
// admin changes purge them by tag. Route `revalidate` values must be literals, so the pages
// repeat this number.
export const THIRTY_DAYS = 2_592_000;
export const RESTAURANTS_TAG = "restaurants";

/** For answers worth keeping in both the browser and Vercel's CDN. Never put on errors. */
export const CACHE_30_DAYS = {
  "Cache-Control": `public, max-age=${THIRTY_DAYS}`,
  "CDN-Cache-Control": `public, max-age=${THIRTY_DAYS}`,
};
