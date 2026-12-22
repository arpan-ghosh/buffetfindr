import { NextRequest, NextResponse } from "next/server";
import { CACHE_30_DAYS } from "@/lib/cache";

const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,255}$/;
const BOT_UA_RE =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|facebot|twitterbot|linkedinbot|whatsapp|slackbot|discordbot|telegrambot|applebot|bingpreview|duckduck|yandex|baidu|semrush|ahrefs|mj12|dotbot|petalbot|bytespider|gptbot|claudebot|anthropic|ccbot|headlesschrome|phantomjs|lighthouse|pingdom|uptime|python-requests|python-urllib|go-http-client|scrapy|wget|curl/i;
const ALLOWED_REFERER_RE =
  /^https?:\/\/([a-z0-9-]+\.)?(buffetfindr\.com|indianbuffetfinder\.com|vercel\.app|localhost)(:\d+)?(\/|$)/i;

export async function GET(req: NextRequest) {
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT_UA_RE.test(ua)) {
    return NextResponse.json({ reviews: [] }, { status: 403 });
  }
  const referer = req.headers.get("referer");
  if (referer && !ALLOWED_REFERER_RE.test(referer)) {
    return NextResponse.json({ reviews: [] }, { status: 403 });
  }

  const placeId = req.nextUrl.searchParams.get("place_id");
  if (!placeId || !PLACE_ID_RE.test(placeId))
    return NextResponse.json({ error: "Valid place_id required" }, { status: 400 });

  const apiKey = process.env.GOOGLE_PLACES_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!apiKey)
    return NextResponse.json({ error: "API key not configured" }, { status: 500 });

  const res = await fetch(
    `https://places.googleapis.com/v1/places/${placeId}?fields=reviews&key=${apiKey}&languageCode=en`,
    { next: { revalidate: 2592000 } } // cache 30 days
  );

  if (!res.ok)
    return NextResponse.json({ reviews: [] }, { headers: { "Cache-Control": "no-store" } });

  const data = await res.json();
  const reviews = (data.reviews ?? []).slice(0, 3).map((r: Record<string, unknown>) => ({
    author:    (r.authorAttribution as Record<string, string>)?.displayName ?? "Anonymous",
    photoUrl:  (r.authorAttribution as Record<string, string>)?.photoUri ?? null,
    rating:    r.rating as number,
    text:      (r.text as Record<string, string>)?.text ?? "",
    timeAgo:   r.relativePublishTimeDescription as string ?? "",
    publishedAt: r.publishTime as string ?? "",
  }));

  return NextResponse.json({ reviews }, { headers: CACHE_30_DAYS });
}
