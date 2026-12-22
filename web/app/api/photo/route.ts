import { NextRequest, NextResponse } from "next/server";
import thumbs from "@/data/thumbs.json";
import { CACHE_30_DAYS } from "@/lib/cache";
import { canStorePhotos, isStored, photoKey, storePhoto } from "@/lib/photo-store";

// Server-only key. NEXT_PUBLIC_ values are shipped to browsers, so that one is for the map.
const KEY = process.env.GOOGLE_PLACES_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

// Google Places photo resource names expire, so the refs stored in the DB go stale.
// When Google rejects one, we look up the place's current photo names and serve the
// photo at the same position instead. Fresh names are cached per server instance.
const FRESH_TTL_MS = 30 * 60 * 1000;
const freshNames = new Map<string, { names: string[]; at: number }>();

// Block automated crawlers/scrapers/preview bots from triggering paid Google GetPhotoMedia calls.
// Real browsers and our iOS/Android mobile app (CFNetwork/Darwin/okhttp/Expo) pass through cleanly.
const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|facebot|twitterbot|linkedinbot|whatsapp|slackbot|discordbot|telegrambot|applebot|bingpreview|duckduck|yandex|baidu|semrush|ahrefs|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|anthropic|ccbot|headlesschrome|phantomjs|lighthouse|pingdom|uptime|python-requests|python-urllib|go-http-client|scrapy|wget|curl/i;

// Allow our own domains (and empty Referer, e.g. native mobile app); block third-party hotlinking.
const ALLOWED_REFERER_RE =
  /^https?:\/\/([a-z0-9-]+\.)?(buffetfindr\.com|indianbuffetfinder\.com|vercel\.app|localhost)(:\d+)?(\/|$)/i;

// Every request here is a paid Google call, so only well-formed photo resource names
// and the widths the apps actually request are passed upstream.
const REF_RE = /^places\/[A-Za-z0-9_-]{10,255}\/photos\/[A-Za-z0-9_-]{10,1024}$/;
// web: 200 (thumbnails), 420 (carousel), 800 (detail); mobile: 200, 600 (default).
const ALLOWED_WIDTHS = [200, 420, 600, 800];
const MAX_PHOTO_INDEX = 20;

// Saved copies of each restaurant's first photo, written by scripts/cache-thumbnails.mjs.
const SAVED = thumbs as Record<string, { src: string }>;

/** Sends the browser to a copy we already hold. */
const toSaved = (path: string, req: NextRequest) =>
  NextResponse.redirect(new URL(path, req.nextUrl), { status: 302, headers: CACHE_30_DAYS });

/** Snaps any requested width to the nearest allowed one (default 600). */
function clampWidth(raw: string | null): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 600;
  return ALLOWED_WIDTHS.reduce((best, w) => (Math.abs(w - n) < Math.abs(best - n) ? w : best));
}

async function fetchPhoto(name: string, w: number) {
  return fetch(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=${w}&key=${KEY}`);
}

/** 403/429 mean Google is refusing us (quota cap, key restriction, billing), not that the ref is stale. */
const isRefusal = (status: number) => status === 403 || status === 429;

/** Puts Google's own explanation in the server logs, with any API key removed. */
async function logUpstreamError(res: Response) {
  const body = await res.text().catch(() => "");
  const safe = body.replace(/AIza[0-9A-Za-z_-]{35}/g, "<key>").replace(/\s+/g, " ").slice(0, 600);
  console.warn(`[photo] Google returned ${res.status}: ${safe}`);
}

async function freshPhotoNames(placeId: string): Promise<string[]> {
  const hit = freshNames.get(placeId);
  if (hit && Date.now() - hit.at < FRESH_TTL_MS) return hit.names;

  const res = await fetch(`https://places.googleapis.com/v1/places/${placeId}`, {
    headers: { "X-Goog-Api-Key": KEY ?? "", "X-Goog-FieldMask": "photos.name" },
  });
  if (!res.ok) {
    // Cache negative result briefly so broken refs don't hammer paid GetPlace repeatedly.
    freshNames.set(placeId, { names: [], at: Date.now() });
    return [];
  }
  const data = await res.json();
  const names: string[] = (data.photos ?? []).map((p: { name: string }) => p.name);
  freshNames.set(placeId, { names, at: Date.now() });
  return names;
}

// Proxies Google Places photo requests so the API key never leaves the server.
// Usage: /api/photo?ref=places/ChIJ.../photos/AXCi2Q...&w=600&i=2
// `i` is the photo's index in the restaurant's photo list (used if the ref has expired).
export async function GET(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT_UA_RE.test(ua)) {
    return new NextResponse(null, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const referer = req.headers.get("referer");
  if (referer && !ALLOWED_REFERER_RE.test(referer)) {
    return new NextResponse(null, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const ref = req.nextUrl.searchParams.get("ref");
  const w   = clampWidth(req.nextUrl.searchParams.get("w"));
  const rawI = Math.trunc(Number(req.nextUrl.searchParams.get("i") ?? "0")) || 0;
  const i   = Math.min(Math.max(rawI, 0), MAX_PHOTO_INDEX);

  if (!ref) return NextResponse.json({ error: "Missing ref" }, { status: 400 });
  if (!REF_RE.test(ref)) return NextResponse.json({ error: "Invalid ref" }, { status: 400 });

  const placeId = ref.match(/^places\/([^/]+)\/photos\//)?.[1] ?? "";

  // A saved copy costs nothing, so use it before asking Google.
  if (i === 0 && SAVED[placeId]) return toSaved(SAVED[placeId].src, req);
  const key = photoKey(placeId, ref);
  if (canStorePhotos && (await isStored(key))) return toSaved(`/thumbs/${key}`, req);

  // A saved copy serves every size from then on, so buy the size the bucket keeps.
  const size = canStorePhotos ? 600 : w;
  let upstream = await fetchPhoto(ref, size);

  // A new photo name can't fix a refusal, so only look one up when the ref itself looks bad.
  if (!upstream.ok && !isRefusal(upstream.status)) {
    if (placeId) {
      const names = await freshPhotoNames(placeId);
      const name = names[i] ?? names[0];
      if (name) upstream = await fetchPhoto(name, size);
    }
  }

  if (!upstream.ok) {
    await logUpstreamError(upstream);
    // `googleStatus` lets the cause be read from the browser's network tab.
    return NextResponse.json(
      { error: "Photo not available", googleStatus: upstream.status },
      { status: isRefusal(upstream.status) ? 503 : 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const type = upstream.headers.get("Content-Type") ?? "image/jpeg";
  // Only real images are kept: a cached broken answer once outlived its fix.
  if (!type.startsWith("image/")) {
    return NextResponse.json({ error: "Photo not available" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const buf = await upstream.arrayBuffer();
  if (canStorePhotos) await storePhoto(key, buf, type);
  return new NextResponse(buf, { headers: { "Content-Type": type, ...CACHE_30_DAYS } });
}
