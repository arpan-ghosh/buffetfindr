import { NextRequest } from "next/server";
import {
  ADMIN_COOKIE, SESSION_SECONDS, adminMode, createSession, isSameOrigin, loginKey, verifyLogin,
} from "@/lib/admin-auth";
import { adminJson } from "@/lib/admin-api";
import { INTERNAL_COOKIE, internalCookie } from "@/lib/internal";
import { getSql } from "@/lib/db";

// Wrong passwords are limited per network address, never site-wide: a stranger guessing can
// only block their own address. The window is fixed, so more tries don't make it longer.
const MAX_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;

const cookie = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return adminJson({ error: "Request blocked." }, 403);
  if (!adminMode()) return adminJson({ error: "Admin login is not configured." }, 503);
  const sql = getSql();
  if (!sql) return adminJson({ error: "Database not configured." }, 503);

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const key = loginKey(req);
  try {
    // Counted before the password is checked, so many tries at once can't slip through.
    const [, rows] = await sql.transaction([
      sql`DELETE FROM admin_login_attempts WHERE window_start < now() - make_interval(mins => ${WINDOW_MINUTES})`,
      sql`
        INSERT INTO admin_login_attempts (key, attempts) VALUES (${key}, 1)
        ON CONFLICT (key) DO UPDATE SET attempts = admin_login_attempts.attempts + 1
        RETURNING attempts
      `,
    ]);
    if ((rows[0].attempts as number) > MAX_ATTEMPTS) {
      return adminJson({ error: `Too many attempts. Please wait ${WINDOW_MINUTES} minutes and try again.` }, 429);
    }
    if (!(await verifyLogin(body))) return adminJson({ error: "That sign-in didn't work. Please check it and try again." }, 401);
    await sql`DELETE FROM admin_login_attempts WHERE key = ${key}`;
  } catch (err) {
    console.error("[admin] sign-in failed:", err instanceof Error ? err.message : err);
    return adminJson({ error: "Sign-in isn't available right now. Please try again." }, 503);
  }

  const res = adminJson({ ok: true });
  res.cookies.set(ADMIN_COOKIE, createSession(), cookie(SESSION_SECONDS));
  res.cookies.set(INTERNAL_COOKIE, "1", internalCookie);
  return res;
}

export async function DELETE(req: NextRequest) {
  if (!isSameOrigin(req)) return adminJson({ error: "Request blocked." }, 403);
  const res = adminJson({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", cookie(0));
  return res;
}
