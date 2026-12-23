/**
 * Batch-analyze buffet schedules for unclassified (and optionally stale) Indian buffet restaurants.
 *
 * Usage:
 *   npm run analyze:backfill
 *   npm run analyze:backfill -- --limit 200 --stale-days 60
 *   npm run analyze:backfill -- --state TX --concurrency 3
 *
 * Flags:
 *   --limit <N>        Max rows to process (default: unlimited)
 *   --state <ST>       2-letter state filter, e.g. TX
 *   --stale-days <D>   Also re-analyze rows fetched more than D days ago
 *                      (NULL rows are always prioritized first, then oldest fetched_at, then highest buffet_score)
 *   --concurrency <N>  Parallel requests per batch (default: 3)
 *
 * Schedules locked on the admin page are skipped.
 *
 * Required env vars (from process.env, web/.env.local, or fallback repo .env.local):
 *   DATABASE_URL
 *   GOOGLE_PLACES_API_KEY (or NEXT_PUBLIC_GOOGLE_MAPS_API_KEY, GOOGLE_MAPS_API_KEY)
 *   ANTHROPIC_API_KEY
 */
import * as dotenv from "dotenv";
import * as fs from "fs";
import * as path from "path";

const localEnvPath = path.join(__dirname, "../.env.local");

if (fs.existsSync(localEnvPath)) {
  dotenv.config({ path: localEnvPath });
}

import { neon } from "@neondatabase/serverless";
import { analyzeBuffetSchedule, type BuffetSchedule, type ScheduleResult } from "../lib/analyze-schedule";

const DEFAULT_CONCURRENCY = 3;
const BATCH_DELAY_MS = 600;
const PROGRESS_EVERY = 25;
const MAX_ATTEMPTS = 3;

interface CliOptions {
  limit: number | null;
  state: string | null;
  staleDays: number | null;
  concurrency: number;
}

interface Row {
  place_id: string;
  name: string;
  state: string | null;
  buffet_score: number | null;
  buffet_schedule_fetched_at: string | null;
}

function parsePositiveInt(flag: string, raw: string | undefined): number {
  if (!raw || !/^[1-9]\d*$/.test(raw)) {
    throw new Error(`Invalid value for ${flag}: expected a positive integer, got "${raw ?? ""}"`);
  }
  return Number.parseInt(raw, 10);
}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    limit: null,
    state: null,
    staleDays: null,
    concurrency: DEFAULT_CONCURRENCY,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      console.log(
        [
          "Usage: tsx scripts/backfill-schedules.ts [options]",
          "",
          "Options:",
          "  --limit <N>        Max rows to process (default: unlimited)",
          "  --state <ST>       Optional 2-letter state filter (e.g. TX)",
          "  --stale-days <D>   Also refresh rows older than D days",
          "  --concurrency <N>  Batch concurrency (default: 3)",
          "  -h, --help         Show this help message",
        ].join("\n")
      );
      process.exit(0);
    }

    const eqIdx = arg.indexOf("=");
    const flag = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const nextValue = () => {
      if (eqIdx >= 0) return arg.slice(eqIdx + 1);
      i++;
      return argv[i];
    };

    switch (flag) {
      case "--limit":
        opts.limit = parsePositiveInt("--limit", nextValue());
        break;
      case "--state": {
        const raw = nextValue()?.trim().toUpperCase();
        if (!raw || !/^[A-Z]{2}$/.test(raw)) {
          throw new Error(`Invalid value for --state: expected a 2-letter state code, got "${raw ?? ""}"`);
        }
        opts.state = raw;
        break;
      }
      case "--stale-days":
        opts.staleDays = parsePositiveInt("--stale-days", nextValue());
        break;
      case "--concurrency":
        opts.concurrency = parsePositiveInt("--concurrency", nextValue());
        break;
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function isTransientError(err: unknown): { transient: boolean; rateLimited: boolean } {
  const status = typeof err === "object" && err !== null && "status" in err
    ? Number((err as { status?: unknown }).status)
    : NaN;
  const msg = err instanceof Error ? err.message : String(err);

  const rateLimited =
    status === 429 ||
    status === 529 ||
    /\b(429|529)\b|rate[_ ]?limit|too many requests|overloaded/i.test(msg);

  if (rateLimited) return { transient: true, rateLimited: true };

  const transient =
    [408, 500, 502, 503, 504].includes(status) ||
    /\b(408|500|502|503|504)\b|timeout|timed out|abort|fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket/i.test(msg);

  return { transient, rateLimited: false };
}

async function analyzeWithRetry(placeId: string): Promise<ScheduleResult> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await analyzeBuffetSchedule(placeId);
    } catch (err) {
      lastErr = err;
      const { transient, rateLimited } = isTransientError(err);
      if (!transient || attempt === MAX_ATTEMPTS) {
        throw err;
      }
      const backoffMs = rateLimited ? 5000 * attempt : 2000 * attempt;
      await sleep(backoffMs);
    }
  }
  throw lastErr;
}

function formatDuration(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m${secs.toString().padStart(2, "0")}s` : `${secs}s`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is not set");
  }
  if (
    !process.env.GOOGLE_PLACES_API_KEY &&
    !process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY &&
    !process.env.GOOGLE_MAPS_API_KEY
  ) {
    throw new Error("GOOGLE_PLACES_API_KEY is not set");
  }

  const sql = neon(process.env.DATABASE_URL);

  const rows = (await sql`
    SELECT place_id, name, state, buffet_score, buffet_schedule_fetched_at
    FROM restaurants
    WHERE is_buffet = true
      AND NOT ('buffet_schedule' = ANY(owner_locked))
      AND (${opts.state}::text IS NULL OR state = ${opts.state})
      AND (
        buffet_schedule_fetched_at IS NULL
        OR (
          ${opts.staleDays}::int IS NOT NULL
          AND buffet_schedule_fetched_at < NOW() - make_interval(days => ${opts.staleDays}::int)
        )
      )
    ORDER BY buffet_schedule_fetched_at ASC NULLS FIRST, buffet_score DESC NULLS LAST
    LIMIT ${opts.limit ?? 1_000_000}
  `) as Row[];

  const filterSummary = [
    opts.state ? `state=${opts.state}` : "state=ALL",
    opts.staleDays !== null ? `stale_days=${opts.staleDays}` : "unclassified_only",
    opts.limit !== null ? `limit=${opts.limit}` : "limit=ALL",
    `concurrency=${opts.concurrency}`,
  ].join(", ");

  console.log(`Backfill starting (${filterSummary}): found ${rows.length} buffet restaurant(s)`);
  if (rows.length === 0) {
    console.log("Nothing to process.");
    return;
  }

  const startMs = Date.now();
  let completed = 0;
  let processed = 0;
  let errors = 0;
  const counts: Record<BuffetSchedule, number> = {
    BOTH: 0,
    WEEKEND_ONLY: 0,
    WEEKDAY_ONLY: 0,
    DISCONTINUED: 0,
    UNKNOWN: 0,
  };

  function logProgress() {
    const pct = ((completed / rows.length) * 100).toFixed(1);
    const elapsed = formatDuration(Date.now() - startMs);
    console.log(
      `[${completed}/${rows.length}] (${pct}%, ${elapsed}) ` +
      `BOTH=${counts.BOTH} WEEKEND_ONLY=${counts.WEEKEND_ONLY} ` +
      `WEEKDAY_ONLY=${counts.WEEKDAY_ONLY} DISCONTINUED=${counts.DISCONTINUED} ` +
      `UNKNOWN=${counts.UNKNOWN} ERRORS=${errors}`
    );
  }

  async function processOne(row: Row) {
    try {
      const result = await analyzeWithRetry(row.place_id);
      let updated = false;
      for (let attempt = 1; attempt <= 2 && !updated; attempt++) {
        try {
          await sql`
            UPDATE restaurants
            SET buffet_schedule = ${result.buffet_schedule},
                buffet_schedule_fetched_at = NOW()
            WHERE place_id = ${row.place_id}
              AND NOT ('buffet_schedule' = ANY(owner_locked))
          `;
          updated = true;
        } catch (dbErr) {
          if (attempt === 2) throw dbErr;
          await sleep(1500);
        }
      }
      counts[result.buffet_schedule] = (counts[result.buffet_schedule] ?? 0) + 1;
      processed++;
    } catch (err) {
      errors++;
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`  ERROR [${row.place_id}] ${row.name} (${row.state ?? "??"}): ${msg}`);
    } finally {
      completed++;
      if (completed % PROGRESS_EVERY === 0 || completed === rows.length) {
        logProgress();
      }
    }
  }

  for (let i = 0; i < rows.length; i += opts.concurrency) {
    const batch = rows.slice(i, i + opts.concurrency);
    await Promise.all(batch.map(row => processOne(row)));
    if (i + opts.concurrency < rows.length) {
      await sleep(BATCH_DELAY_MS);
    }
  }

  const totalElapsed = formatDuration(Date.now() - startMs);
  console.log("\n── Backfill Summary ─────────────────────");
  console.log(`  BOTH          : ${counts.BOTH}`);
  console.log(`  WEEKEND_ONLY  : ${counts.WEEKEND_ONLY}`);
  console.log(`  WEEKDAY_ONLY  : ${counts.WEEKDAY_ONLY}`);
  console.log(`  DISCONTINUED  : ${counts.DISCONTINUED}`);
  console.log(`  UNKNOWN       : ${counts.UNKNOWN}`);
  console.log(`  ERRORS        : ${errors}`);
  console.log(`  Succeeded     : ${processed}/${rows.length}`);
  console.log(`  Total handled : ${completed}/${rows.length} (${totalElapsed})`);
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
