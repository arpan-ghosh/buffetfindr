import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE, expectedAdminToken, verifyAdminSecret } from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  const token = expectedAdminToken();
  if (!token) {
    return NextResponse.json(
      { error: "ADMIN_SECRET is not configured on this server." },
      { status: 503 },
    );
  }

  const body = await req.json().catch(() => null) as { secret?: unknown } | null;
  const secret = typeof body?.secret === "string" ? body.secret : "";
  if (!verifyAdminSecret(secret)) {
    return NextResponse.json({ error: "Invalid admin secret." }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
