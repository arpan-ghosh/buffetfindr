import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { isPasswordHash, verifyPassword } from "@/lib/password";

export const ADMIN_COOKIE = "bf_admin";
export const SESSION_SECONDS = 60 * 60 * 24 * 7;

/** "password": username and password. "secret": the older single ADMIN_SECRET. */
export type AdminMode = "password" | "secret";
type Credentials =
  | { mode: "password"; username: string; hash: string }
  | { mode: "secret"; secret: string };

/** ADMIN_SECRET stops working, for the login and as a bearer token, once both new values are set. */
function credentials(): Credentials | null {
  const username = process.env.ADMIN_USERNAME?.trim();
  const hash = process.env.ADMIN_PASSWORD_HASH?.trim();
  if (username && hash && isPasswordHash(hash)) return { mode: "password", username, hash };
  const secret = process.env.ADMIN_SECRET?.trim();
  return secret ? { mode: "secret", secret } : null;
}

export const adminMode = (): AdminMode | null => credentials()?.mode ?? null;

function safeEqual(a: string, b: string): boolean {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export async function verifyLogin(body: Record<string, unknown> | null): Promise<boolean> {
  const creds = credentials();
  const text = (key: string) => (typeof body?.[key] === "string" ? (body[key] as string).slice(0, 1000) : "");
  if (!creds) return false;
  if (creds.mode === "secret") return safeEqual(text("secret").trim(), creds.secret);
  // Both are always checked, so timing doesn't tell which one was wrong.
  const userOk = safeEqual(text("username").trim().toLowerCase(), creds.username.toLowerCase());
  const passwordOk = await verifyPassword(text("password"), creds.hash);
  return userOk && passwordOk;
}

// ── Session cookie: v2.<expires>.<random>.<signature> ─────────────────────────

/** The key comes from the credentials, so changing the password signs every device out. */
function sign(payload: string, creds: Credentials): string {
  const material = creds.mode === "password" ? `${creds.username}\n${creds.hash}` : creds.secret;
  const key = createHash("sha256").update(`buffetfindr-admin-session-v2\n${creds.mode}\n${material}`).digest();
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function createSession(now = Date.now()): string {
  const creds = credentials();
  if (!creds) throw new Error("Admin login is not configured.");
  const payload = `v2.${Math.floor(now / 1000) + SESSION_SECONDS}.${randomBytes(16).toString("base64url")}`;
  return `${payload}.${sign(payload, creds)}`;
}

export function isValidAdminCookie(cookie: string | undefined, now = Date.now()): boolean {
  const creds = credentials();
  const m = /^(v2\.(\d{1,12})\.[A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(cookie ?? "");
  if (!creds || !m) return false;
  return safeEqual(m[3], sign(m[1], creds)) && Number(m[2]) * 1000 > now;
}

// ── Requests ──────────────────────────────────────────────────────────────────

/** True when the browser says the request came from a page on this same host. */
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false; // "null"
  }
}

type AuthResult = { ok: true } | { ok: false; status: 401 | 403 | 503; error: string };

/** Every admin route calls this first. Anything but a read must also come from our own page. */
export function checkAdminRequest(req: NextRequest): AuthResult {
  const creds = credentials();
  if (!creds) return { ok: false, status: 503, error: "Admin login is not configured." };

  const auth = req.headers.get("authorization");
  if (creds.mode === "secret" && auth?.startsWith("Bearer ") && safeEqual(auth.slice(7).trim(), creds.secret)) {
    return { ok: true }; // no cookie involved, so another site can't forge it
  }
  if (!isValidAdminCookie(req.cookies.get(ADMIN_COOKIE)?.value)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  if (req.method !== "GET" && req.method !== "HEAD" && !isSameOrigin(req)) {
    return { ok: false, status: 403, error: "Request blocked." };
  }
  return { ok: true };
}

/** Who is trying to sign in, as a keyed hash: the address itself is never stored. */
export function loginKey(req: NextRequest): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  // One home or phone gets a whole IPv6 /64, so count that as one address.
  const network = ip.includes(":") ? expandIpv6(ip).slice(0, 4).join(":") : ip;
  const creds = credentials();
  return createHmac("sha256", creds ? sign("login-key", creds) : "").update(network).digest("base64url");
}

function expandIpv6(ip: string): string[] {
  const [head, tail] = ip.toLowerCase().split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - h.length - t.length);
  return [...h, ...Array<string>(zeros).fill("0"), ...t].map(g => g.replace(/^0+(?=.)/, ""));
}
