import type { NextConfig } from "next";

// Public-read bucket on the main Neon branch (see neon.ts). Reading it needs no credentials.
const THUMBS_ORIGIN = "https://br-round-scene-aptuiqoe.storage.c-7.us-east-1.aws.neon.tech/thumbnails";

const nextConfig: NextConfig = {
  // Always put <title>, description and canonical in <head>. By default Next.js may stream
  // them into <body> on pages rendered per request (restaurant pages), for Googlebot too but
  // never for Bingbot, and Google only accepts a canonical from <head>.
  htmlLimitedBots: /.*/,
  // The restaurants API falls back to these JSON files when the database is unavailable.
  outputFileTracingIncludes: {
    "/api/restaurants": ["./data/*.json"],
    "/buffets": ["./data/*_buffets.json"],
    "/buffets/[region]": ["./data/*_buffets.json"],
    "/buffets/[region]/opengraph-image": ["./data/*_buffets.json"],
    "/buffets/[region]/[city]": ["./data/*_buffets.json"],
    "/buffets/[region]/[city]/opengraph-image": ["./data/*_buffets.json"],
    "/restaurant/[place_id]": ["./data/*_buffets.json"],
    "/sitemap.xml": ["./data/*_buffets.json"],
    "/old/buffets/[region]": ["./data/*_buffets.json"],
    "/old/restaurant/[place_id]": ["./data/*_buffets.json"],
  },
  // Saved thumbnails live in Neon's public bucket. Serving them through our own domain
  // lets Vercel's CDN cache them, so Neon is only asked on a cache miss.
  async rewrites() {
    return [{ source: "/thumbs/:file", destination: `${THUMBS_ORIGIN}/:file` }];
  },
  // The current design was tried out at /v2 first; links shared then still work.
  async redirects() {
    return [
      { source: "/v2", destination: "/", permanent: false },
      { source: "/v2/:path*", destination: "/:path*", permanent: false },
    ];
  },
  async headers() {
    return [{ source: "/thumbs/:file", headers: [{ key: "x-vercel-enable-rewrite-caching", value: "1" }] }];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "maps.googleapis.com" },
      { protocol: "https", hostname: "places.googleapis.com" },
    ],
  },
};

export default nextConfig;
