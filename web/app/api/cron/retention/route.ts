import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { deleteExpired } from "@/lib/retention";

export const dynamic = "force-dynamic";

/** Daily cleanup (see vercel.json). Only deletes rows already past their limit, so calling it is harmless. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const sql = getSql();
  if (!sql) return NextResponse.json({ error: "Database not configured." }, { status: 503 });
  await sql.transaction(deleteExpired(sql));
  return NextResponse.json({ ok: true });
}
