import { NextRequest, NextResponse } from "next/server";
import { checkAdminRequest } from "@/lib/admin-auth";
import { PLACE_ID_RE } from "@/lib/analyze-schedule";

// GET /api/admin/listings?q=<name, city or place_id>   up to 30 matches, hidden and discontinued included
// GET /api/admin/listings?place_id=ChIJ…               one listing and its private correction log
//
// Admin only: the log holds owners' contact details.

const MAX_RESULTS = 30;
const NO_STORE = { headers: { "Cache-Control": "private, no-store" } };

export async function GET(req: NextRequest) {
  const auth = checkAdminRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  }
  const { neon } = await import("@neondatabase/serverless");
  const sql = neon(process.env.DATABASE_URL);

  const placeId = req.nextUrl.searchParams.get("place_id")?.trim();
  if (placeId) {
    if (!PLACE_ID_RE.test(placeId)) return NextResponse.json({ error: "Invalid place_id." }, { status: 400 });
    const [rows, history] = await Promise.all([
      sql`
        SELECT place_id, name, address, state, phone, website, is_buffet, buffet_score, buffet_schedule,
               buffet_days, buffet_hours, hours, owner_confirmed_at, owner_locked
        FROM restaurants WHERE place_id = ${placeId}
      `,
      sql`
        SELECT id, old_values, new_values, buffet_price, contact_name, contact_email, contact_phone,
               source, notes, created_at
        FROM restaurant_corrections WHERE place_id = ${placeId}
        ORDER BY id DESC LIMIT 50
      `,
    ]);
    if (!rows.length) return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    return NextResponse.json({ listing: rows[0], history }, NO_STORE);
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 255) {
    return NextResponse.json({ error: "Type at least 2 characters." }, { status: 400 });
  }
  // Every word must appear in the name or address, so "saffron baltimore" works.
  const words = q.split(/[\s,]+/).filter(Boolean).slice(0, 8).map(w => `%${w.replace(/[\\%_]/g, "\\$&")}%`);
  const listings = await sql`
    SELECT place_id, name, address, is_buffet, buffet_schedule, owner_confirmed_at, owner_locked
    FROM restaurants
    WHERE place_id = ${q} OR concat_ws(' ', name, address) ILIKE ALL(${words}::text[])
    ORDER BY (place_id = ${q}) DESC, is_buffet DESC NULLS LAST, name, id
    LIMIT ${MAX_RESULTS + 1}
  `;
  return NextResponse.json(
    { listings: listings.slice(0, MAX_RESULTS), more: listings.length > MAX_RESULTS },
    NO_STORE,
  );
}
