"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";
import { recordEvent } from "@/lib/record-event";

/** Vercel Web Analytics plus our own page counts. Admin pages are left out of both. */
export function SiteAnalytics() {
  const pathname = usePathname();

  useEffect(() => {
    recordEvent({ event: "page_view" });
    const [, section, key] = pathname.split("/");
    if (section === "restaurant" && key) recordEvent({ event: "listing_view", place: key });
    if (section === "buffets" && key) recordEvent({ event: "region_view", region: key });
  }, [pathname]);

  return <Analytics beforeSend={e => (new URL(e.url).pathname.startsWith("/admin") ? null : e)} />;
}
