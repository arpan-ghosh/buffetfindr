import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // The home page loads its listings from /api/restaurants, so crawlers need it to
        // render them. The longest matching rule wins, so the rest of /api/ stays blocked.
        allow: ["/", "/api/restaurants"],
        disallow: ["/admin", "/api/"],
      },
    ],
    sitemap: "https://www.buffetfindr.com/sitemap.xml",
    host: "https://www.buffetfindr.com",
  };
}
