import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { invalidateByTag } from "@vercel/functions";
import { RESTAURANTS_TAG } from "@/lib/cache";
import { checkAdminRequest } from "@/lib/admin-auth";
import { PLACE_ID_RE } from "@/lib/analyze-schedule";

const SUBMISSION_STATUSES = new Set(["pending", "approved", "rejected"]);
const RESTAURANT_ACTIONS = new Set([
  "mark_discontinued",
  "remove_buffet",
  "verify_buffet",
  "clear_downvotes",
]);

export async function GET(req: NextRequest) {
  const auth = checkAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);

  const [submissions, flagged, statsRows] = await Promise.all([
    sql`
      SELECT id, name, city, state, phone, website, notes, status, submitted_at
      FROM restaurant_submissions
      ORDER BY submitted_at DESC
      LIMIT 200
    `,
    sql`
      SELECT
        f.place_id,
        COUNT(*) FILTER (WHERE f.vote = 'up')::int AS up_votes,
        COUNT(*) FILTER (WHERE f.vote = 'down')::int AS down_votes,
        MAX(f.created_at) AS last_vote_at,
        r.name,
        r.address,
        r.state,
        r.buffet_score,
        r.buffet_confidence,
        r.buffet_schedule,
        r.is_buffet,
        r.verified
      FROM restaurant_feedback f
      LEFT JOIN restaurants r ON r.place_id = f.place_id
      GROUP BY
        f.place_id, r.name, r.address, r.state,
        r.buffet_score, r.buffet_confidence, r.buffet_schedule, r.is_buffet, r.verified
      HAVING COUNT(*) FILTER (WHERE f.vote = 'down') > 0
      ORDER BY COUNT(*) FILTER (WHERE f.vote = 'down') DESC, MAX(f.created_at) DESC
      LIMIT 150
    `,
    sql`
      SELECT
        COUNT(*) FILTER (WHERE is_buffet = true)::int AS total_buffets,
        COUNT(*) FILTER (WHERE is_buffet = true AND buffet_schedule = 'DISCONTINUED')::int AS discontinued_buffets
      FROM restaurants
    `,
  ]);

  const s = (statsRows[0] as { total_buffets: number; discontinued_buffets: number } | undefined) ?? {
    total_buffets: 0,
    discontinued_buffets: 0,
  };

  return NextResponse.json({
    submissions,
    flagged,
    stats: {
      totalBuffets: s.total_buffets,
      discontinuedBuffets: s.discontinued_buffets,
      pendingSubmissions: (submissions as { status?: string }[]).filter(r => (r.status ?? "pending") === "pending").length,
      flaggedCount: flagged.length,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const auth = checkAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);

  if (body.kind === "submission") {
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const status = typeof body.status === "string" ? body.status.trim() : "";
    if (!id || !SUBMISSION_STATUSES.has(status)) {
      return NextResponse.json({ error: "Valid submission id and status required." }, { status: 400 });
    }
    const updated = await sql`
      UPDATE restaurant_submissions
      SET status = ${status}
      WHERE id = ${id}
      RETURNING id, status
    `;
    if (!updated.length) return NextResponse.json({ error: "Submission not found." }, { status: 404 });
    return NextResponse.json({ ok: true, submission: updated[0] });
  }

  if (body.kind === "restaurant") {
    const placeId = typeof body.place_id === "string" ? body.place_id.trim() : "";
    const action = typeof body.action === "string" ? body.action.trim() : "";
    if (!PLACE_ID_RE.test(placeId) || !RESTAURANT_ACTIONS.has(action)) {
      return NextResponse.json({ error: "Valid place_id and action required." }, { status: 400 });
    }

    if (action === "mark_discontinued") {
      await sql`
        UPDATE restaurants
        SET buffet_schedule = 'DISCONTINUED',
            buffet_schedule_fetched_at = NOW(),
            updated_at = NOW()
        WHERE place_id = ${placeId}
      `;
    } else if (action === "remove_buffet") {
      await sql`
        UPDATE restaurants
        SET is_buffet = false,
            updated_at = NOW()
        WHERE place_id = ${placeId}
      `;
    } else if (action === "verify_buffet") {
      await sql`
        UPDATE restaurants
        SET is_buffet = true,
            verified = true,
            buffet_confidence = 'HIGH',
            buffet_score = GREATEST(COALESCE(buffet_score, 0), 80),
            updated_at = NOW()
        WHERE place_id = ${placeId}
      `;
    } else if (action === "clear_downvotes") {
      await sql`
        DELETE FROM restaurant_feedback
        WHERE place_id = ${placeId} AND vote = 'down'
      `;
    }
    // Lists and pages are cached for 30 days, so a change to a restaurant refreshes them now.
    if (action !== "clear_downvotes") {
      try {
        revalidatePath(`/restaurant/${placeId}`);
        revalidatePath("/buffets", "layout");
        await invalidateByTag(RESTAURANTS_TAG);
      } catch (err) {
        console.warn("[admin] saved, but the cache was not purged:", err instanceof Error ? err.message : err);
      }
    }
    return NextResponse.json({ ok: true, place_id: placeId, action });
  }

  return NextResponse.json({ error: "Unknown update kind." }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const auth = checkAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }

  const body = await req.json().catch(() => null) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!id) return NextResponse.json({ error: "Submission id required." }, { status: 400 });

  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);
  await sql`DELETE FROM restaurant_submissions WHERE id = ${id}`;
  return NextResponse.json({ ok: true, id });
}
