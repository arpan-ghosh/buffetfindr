import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getSql } from "@/lib/db";
import { INTERNAL_COOKIE } from "@/lib/internal";
import { PLACE_ID } from "@/lib/site-events";
import { isVote, saveVote, type Vote } from "@/lib/votes";

const FILE = path.join(process.cwd(), "data", "feedback.json");
const USE_DB = !!process.env.DATABASE_URL;

type Votes = Record<string, { up: number; down: number }>;

// ── DB helpers (only imported when DATABASE_URL is set) ───────────────────────

async function dbGet(ids: string[]): Promise<Votes> {
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL!);
  const rows = await sql`
    SELECT place_id, vote, COUNT(*)::int AS cnt
    FROM restaurant_feedback
    WHERE place_id = ANY(${ids})
    GROUP BY place_id, vote
  `;
  const result: Votes = {};
  for (const r of rows as { place_id: string; vote: string; cnt: number }[]) {
    if (!result[r.place_id]) result[r.place_id] = { up: 0, down: 0 };
    result[r.place_id][r.vote as "up" | "down"] = r.cnt;
  }
  return result;
}

// Best effort against a script changing the totals: each server instance counts separately,
// in memory only. The address is never stored.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 30;
let windowStart = 0;
const hits = new Map<string, number>();

function tooMany(ip: string): boolean {
  const now = Date.now();
  if (now - windowStart > WINDOW_MS || hits.size > 5000) { hits.clear(); windowStart = now; }
  const n = (hits.get(ip) ?? 0) + 1;
  hits.set(ip, n);
  return n > MAX_PER_WINDOW;
}

// ── File helpers (local dev only) ─────────────────────────────────────────────

function fileLoad(): Votes {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")); }
  catch { return {}; }
}
function fileSave(data: Votes) {
  fs.writeFileSync(FILE, JSON.stringify(data, null, 2));
}

// ── Route handlers ────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const ids = req.nextUrl.searchParams.get("ids")?.split(",").filter(Boolean) ?? [];
  if (!ids.length) return NextResponse.json({});

  if (USE_DB) {
    const result = await dbGet(ids);
    for (const id of ids) if (!result[id]) result[id] = { up: 0, down: 0 };
    return NextResponse.json(result);
  }

  const all = fileLoad();
  const result: Votes = {};
  for (const id of ids) result[id] = all[id] ?? { up: 0, down: 0 };
  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const place_id: unknown = body?.place_id;
  const vote: unknown = body?.vote;
  const previous: Vote | null = isVote(body?.previous) ? body.previous : null;
  if (typeof place_id !== "string" || !PLACE_ID.test(place_id) || !isVote(vote))
    return NextResponse.json({ error: "Invalid" }, { status: 400 });

  if (USE_DB) {
    // The owner's own browser: answer as usual, save nothing.
    if (req.cookies.get(INTERNAL_COOKIE)?.value === "1")
      return NextResponse.json((await dbGet([place_id]))[place_id] ?? { up: 0, down: 0 });
    if (tooMany(req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"))
      return NextResponse.json({ error: "Too many votes. Please try again later." }, { status: 429 });
    return NextResponse.json(await saveVote(getSql()!, place_id, vote, previous));
  }

  const all = fileLoad();
  if (!all[place_id]) all[place_id] = { up: 0, down: 0 };
  if (previous && previous !== vote)
    all[place_id][previous] = Math.max(0, all[place_id][previous] - 1);
  if (previous === vote) {
    all[place_id][vote] = Math.max(0, all[place_id][vote] - 1);
    fileSave(all);
    return NextResponse.json({ ...all[place_id], cleared: true });
  }
  all[place_id][vote]++;
  fileSave(all);
  return NextResponse.json(all[place_id]);
}
