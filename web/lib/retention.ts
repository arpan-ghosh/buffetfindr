import type { NeonQueryFunction } from "@neondatabase/serverless";
import { SEARCH_RETENTION_DAYS } from "@/lib/site-events";

/** Deletes what the privacy page says we don't keep. Runs with every saved count and daily (vercel.json). */
export const deleteExpired = (sql: NeonQueryFunction<false, false>) => [
  sql`DELETE FROM search_terms_daily WHERE day <= (now() AT TIME ZONE 'America/New_York')::date - ${SEARCH_RETENTION_DAYS}::int`,
  sql`DELETE FROM admin_login_attempts WHERE window_start < now() - interval '15 minutes'`,
];
