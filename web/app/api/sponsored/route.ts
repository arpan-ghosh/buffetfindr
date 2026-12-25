import { NextResponse } from "next/server";
import { SPONSORED_TAG } from "@/lib/cache";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Public: the running sponsored spots. Admin changes purge it; the browser checks `ends_at`. */
export async function GET() {
  const sql = getSql();
  if (!sql) return NextResponse.json({ sponsored: [] });
  try {
    const sponsored = await sql`
      SELECT place_id, region, ends_at FROM sponsorships
      WHERE starts_at <= now() AND ends_at > now()
      ORDER BY id
    `;
    return NextResponse.json({ sponsored }, {
      headers: { "Cache-Control": "public, s-maxage=86400", "Vercel-Cache-Tag": SPONSORED_TAG },
    });
  } catch (err) {
    console.error("[sponsored] not loaded:", err instanceof Error ? err.message : err);
    return NextResponse.json({ sponsored: [] }, { headers: { "Cache-Control": "public, s-maxage=60" } });
  }
}
