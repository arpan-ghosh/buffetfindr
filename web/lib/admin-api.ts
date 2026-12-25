import { NextRequest, NextResponse } from "next/server";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import { checkAdminRequest } from "@/lib/admin-auth";
import { getSql } from "@/lib/db";
import { INTERNAL_COOKIE, internalCookie } from "@/lib/internal";

export const PERIODS = [7, 30, 90] as const;

export const adminJson = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

type Sql = NeonQueryFunction<false, false>;

/** Runs `work` only for a signed-in admin, and hides database errors from the response. */
export async function withAdmin(req: NextRequest, work: (sql: Sql) => Promise<NextResponse>): Promise<NextResponse> {
  const auth = checkAdminRequest(req);
  if (!auth.ok) return adminJson({ error: auth.error }, auth.status);
  const sql = getSql();
  if (!sql) return adminJson({ error: "Database not configured." }, 503);
  try {
    const res = await work(sql);
    res.cookies.set(INTERNAL_COOKIE, "1", internalCookie); // also covers sessions from before this existed
    return res;
  } catch (err) {
    console.error(`[admin] ${req.method} ${req.nextUrl.pathname} failed:`, err instanceof Error ? err.message : err);
    return adminJson({ error: "The database didn't answer. Please try again." }, 500);
  }
}

/** ?days=7|30|90, otherwise 30. */
export function periodDays(req: NextRequest): number {
  const n = Number(req.nextUrl.searchParams.get("days"));
  return (PERIODS as readonly number[]).includes(n) ? n : 30;
}
