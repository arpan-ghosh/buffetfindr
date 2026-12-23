import { NextRequest, NextResponse } from "next/server";
import { checkAdminRequest } from "@/lib/admin-auth";
import { PLACE_ID_RE } from "@/lib/analyze-schedule";
import { InvalidCorrection, planEdit, planModeration } from "@/lib/corrections";
import { purgeRestaurant } from "@/lib/purge";
import { saveCorrection, type SaveResult } from "@/lib/save-correction";

const SUBMISSION_STATUSES = new Set(["pending", "approved", "rejected"]);
const RESTAURANT_ACTIONS = new Set([
  "mark_discontinued",
  "remove_buffet",
  "verify_buffet",
  "clear_downvotes",
  "edit_restaurant", // body shape: planEdit in lib/corrections.ts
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

    if (action === "clear_downvotes") {
      const deleted = await sql`
        DELETE FROM restaurant_feedback
        WHERE place_id = ${placeId} AND vote = 'down'
        RETURNING id
      `;
      if (!deleted.length) return NextResponse.json({ error: "No downvotes found." }, { status: 404 });
      return NextResponse.json({ ok: true, place_id: placeId, action });
    }

    let result: SaveResult;
    try {
      result = await saveCorrection(sql, placeId, row =>
        action === "edit_restaurant"
          ? planEdit(body, row)
          : planModeration(action as Parameters<typeof planModeration>[0], row),
      );
    } catch (err) {
      if (err instanceof InvalidCorrection) return NextResponse.json({ error: err.message }, { status: 400 });
      console.error("[admin] save failed:", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "Could not save. Reload the listing before trying again." }, { status: 500 });
    }
    switch (result.status) {
      case "not_found":
        return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
      case "conflict":
        return NextResponse.json({ error: "The listing changed while saving. Nothing was changed; try again." }, { status: 409 });
      case "nothing":
        return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
      case "logged":
        return NextResponse.json({ ok: true, place_id: placeId, action, changed: [] });
      case "saved": {
        const purged = await purgeRestaurant(placeId);
        return NextResponse.json({
          ok: true, place_id: placeId, action, changed: result.changed, cache_purged: purged,
          ...(purged ? {} : {
            warning: "Saved, but the site's cache wasn't refreshed. Visitors may see the old version until the next deployment.",
          }),
        });
      }
    }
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
