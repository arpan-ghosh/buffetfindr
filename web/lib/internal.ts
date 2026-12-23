/**
 * Marks a browser that has signed in to /admin, so its visits, clicks, searches and votes
 * aren't counted. It says nothing about who is using it and grants no access. It outlives
 * the admin session on purpose: signing out doesn't turn the owner into a visitor.
 */
export const INTERNAL_COOKIE = "bf_internal";

export const internalCookie = {
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
}; // readable by scripts, because the browser decides whether to count

export const isInternalBrowser = () =>
  typeof document !== "undefined" && document.cookie.split("; ").includes(`${INTERNAL_COOKIE}=1`);
