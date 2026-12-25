import type { Metadata } from "next";
import Link from "next/link";
import { neon } from "@neondatabase/serverless";
import { ChevronRight, Map } from "lucide-react";
import { ALL_REGION_FILES, REGION_KEYS, inRegion } from "@/lib/regions";
import { REGION_META } from "@/lib/region-meta";
import { snapshotBuffets } from "@/lib/snapshot";
import { CitiesDirectory, type CityEntry } from "@/components/CitiesDirectory";
import { keepBriefly } from "@/lib/cache";
import { jsonLdHtml } from "@/lib/json-ld";

export const revalidate = 2592000; // 30 days (ISR); admin changes and deployments refresh sooner

export const metadata: Metadata = {
  title: "Indian Buffets by City — 68 US, Canada, UK & Singapore Metro Areas | BuffetFindr",
  description:
    "Browse verified Indian and South Asian buffet restaurants across 68 metro areas in the US, Canada, UK & Singapore. Compare daily, weekend, and weekday lunch buffets with hours, ratings, and maps.",
  openGraph: {
    title: "Indian Buffets by City — 68 US, Canada, UK & Singapore Metro Areas | BuffetFindr",
    description:
      "Browse 2,500+ Indian buffet restaurants across 68 US, Canada, UK & Singapore metro areas with schedules, ratings, and interactive maps.",
    type: "website",
    siteName: "BuffetFindr",
  },
  alternates: { canonical: "https://www.buffetfindr.com/buffets" },
};

type MinimalRow = {
  place_id: string;
  state: string | null;
  lat: number | null;
  lng: number | null;
  buffet_confidence: string | null;
};

async function loadAllBuffets(): Promise<MinimalRow[]> {
  try {
    const sql = neon(process.env.DATABASE_URL!);
    return (await sql`
      SELECT place_id, state, lat, lng, buffet_confidence
      FROM restaurants
      WHERE is_buffet = true
    `) as unknown as MinimalRow[];
  } catch (err) {
    console.error("[buffets-index] DB failed, using JSON snapshot:", err instanceof Error ? err.message : err);
    await keepBriefly();
    return snapshotBuffets(ALL_REGION_FILES).map(r => ({
      place_id: r.place_id,
      state: r.state ?? null,
      lat: r.lat ?? null,
      lng: r.lng ?? null,
      buffet_confidence: r.buffet_confidence ?? null,
    }));
  }
}

export default async function BuffetsDirectoryPage() {
  const rows = await loadAllBuffets();

  const cities: CityEntry[] = REGION_KEYS.map(key => {
    const meta = REGION_META[key] ?? { label: key, description: key, group: "South" as const };
    let count = 0;
    let verifiedCount = 0;
    for (const r of rows) {
      if (inRegion(r, key)) {
        count++;
        if (r.buffet_confidence === "HIGH") verifiedCount++;
      }
    }
    return {
      key,
      label: meta.label,
      description: meta.description,
      group: meta.group,
      count,
      verifiedCount,
    };
  });

  const totalBuffets = rows.length;
  const totalVerified = rows.filter(r => r.buffet_confidence === "HIGH").length;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Indian Buffets by US, Canada, UK & Singapore Metro Area",
    description: `Directory of ${totalBuffets} Indian buffet restaurants across ${cities.length} US, Canada, UK & Singapore metro areas.`,
    url: "https://www.buffetfindr.com/buffets",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: cities.length,
      itemListElement: cities.map((c, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: `Indian Buffets in ${c.label}`,
        url: `https://www.buffetfindr.com/buffets/${c.key}`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }}
      />

      <div className="min-h-dvh bg-[var(--bg)] font-[family-name:var(--font-geist-sans)]">
        <header className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-[var(--border)] px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 text-sm text-[var(--muted)] hover:text-[var(--text)] transition-colors"
            >
              <img src="/icon.png" alt="BuffetFindr" className="w-6 h-6 rounded-lg object-cover" />
              <span className="font-semibold">BuffetFindr</span>
            </Link>
            <span className="text-[var(--border)]">/</span>
            <span className="text-sm font-semibold text-[var(--text)]">All Cities</span>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-600 transition-colors"
          >
            <Map size={13} /> Open Map
          </Link>
        </header>

        <main className="max-w-4xl mx-auto px-4 py-8">
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text)] mb-2">
              Indian Buffets Across {cities.length} US, Canada, UK &amp; Singapore Metros
            </h1>
            <p className="text-sm text-[var(--muted)] leading-relaxed">
              Explore {totalBuffets.toLocaleString()} Indian and South Asian buffet restaurants ({totalVerified.toLocaleString()} verified) with daily &amp; weekend schedules, ratings, hours, and maps.
            </p>
          </div>

          {/* Open map CTA */}
          <Link
            href="/"
            className="flex items-center justify-between rounded-2xl bg-brand-500 text-white px-5 py-4 mb-8 hover:bg-brand-600 transition-colors group"
          >
            <div>
              <p className="font-semibold text-sm">Browse on the interactive nationwide map</p>
              <p className="text-xs text-white/80 mt-0.5">
                Filter by confidence, weekday/weekend buffet schedule, or search by restaurant
              </p>
            </div>
            <ChevronRight size={18} className="group-hover:translate-x-0.5 transition-transform flex-shrink-0" />
          </Link>

          <CitiesDirectory cities={cities} />

          <footer className="text-[11px] text-[var(--muted)] text-center mt-10 pb-6 flex items-center justify-center gap-2 flex-wrap">
            <span>Data sourced from Google Places</span>
            <span>·</span>
            <Link href="/" className="underline hover:text-[var(--text)]">Interactive Map</Link>
            <span>·</span>
            <Link href="/blog" className="underline hover:text-[var(--text)]">Blog</Link>
            <span>·</span>
            <Link href="/for-restaurants" className="underline hover:text-[var(--text)]">For restaurants</Link>
            <span>·</span>
            <Link href="/privacy" className="underline hover:text-[var(--text)]">Privacy</Link>
          </footer>
        </main>
      </div>
    </>
  );
}
