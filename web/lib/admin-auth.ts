import { createHash, createHmac, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

export const ADMIN_COOKIE = "bf_admin";

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

export function expectedAdminToken(): string | null {
  const secret = process.env.ADMIN_SECRET?.trim();
  if (!secret) return null;
  return createHmac("sha256", secret).update("buffetfindr-admin-session-v1").digest("hex");
}

export function verifyAdminSecret(candidate: string): boolean {
  const secret = process.env.ADMIN_SECRET?.trim();
  if (!secret || !candidate) return false;
  return safeEqual(candidate.trim(), secret);
}

export function isValidAdminCookie(cookieValue: string | undefined): boolean {
  const expected = expectedAdminToken();
  if (!expected || !cookieValue) return false;
  return safeEqual(cookieValue, expected);
}

export function checkAdminRequest(
  req: NextRequest,
): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const secret = process.env.ADMIN_SECRET?.trim();
  if (!secret) {
    return { ok: false, status: 503, error: "ADMIN_SECRET is not configured on this server." };
  }

  const cookieVal = req.cookies.get(ADMIN_COOKIE)?.value;
  if (isValidAdminCookie(cookieVal)) return { ok: true };

  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ") && verifyAdminSecret(auth.slice(7))) {
    return { ok: true };
  }

  return { ok: false, status: 401, error: "Unauthorized" };
}
