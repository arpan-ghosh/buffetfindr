import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { neon } from "@neondatabase/serverless";
import { ChevronRight } from "lucide-react";
import { REGION_DEFS, inRegion } from "@/lib/regions";
import { REGION_META } from "@/lib/region-meta";
import { snapshotBuffets } from "@/lib/snapshot";
import { groupSuburbs } from "@/lib/suburbs";
import { RegionBuffetList } from "@/components/RegionBuffetList";
import type { Restaurant, RestaurantSummary } from "@/lib/types";
import { keepBriefly } from "@/lib/cache";
import { jsonLdHtml } from "@/lib/json-ld";
import { SponsorBubble } from "@/components/SponsorBubble";
import { TryBeta } from "@/components/TryBeta";

export const revalidate = 2592000; // 30 days (ISR); admin changes and deployments refresh sooner
// None are built up front; each page is cached after its first visit. Without this, Next
// renders the route on every visit.
export const generateStaticParams = async () => [];

async function getRegionBuffets(region: string): Promise<Restaurant[]> {
  try {
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`
      SELECT place_id, name, address, state, lat, lng, rating, review_count,
             hours, photo_refs, buffet_score, buffet_confidence, is_buffet, buffet_schedule
      FROM restaurants
      WHERE is_buffet = true AND state = ANY(${REGION_DEFS[region].states}::text[])
      ORDER BY buffet_score DESC
    `;
    return (rows as unknown as Restaurant[]).filter(r => inRegion(r, region));
  } catch (err) {
    console.error("[suburb] DB failed, using JSON snapshot:", err instanceof Error ? err.message : err);
    await keepBriefly();
    return snapshotBuffets(REGION_DEFS[region].files)
      .filter(r => inRegion(r, region))
      .sort((a, b) => (b.buffet_score ?? 0) - (a.buffet_score ?? 0));
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ region: string; city: string }>;
}): Promise<Metadata> {
  const { region, city: citySlug } = await params;
  const meta = REGION_META[region];
  if (!meta || !REGION_DEFS[region]) return { title: "Not Found | BuffetFindr" };

  const all = await getRegionBuffets(region);
  const match = groupSuburbs(all, 1).find(g => g.slug === citySlug);
  if (!match) return { title: "Not Found | BuffetFindr" };

  const placeLabel = match.state ? `${match.city}, ${match.state}` : match.city;
  const title = `Indian Buffets in ${placeLabel} | BuffetFindr`;
  const description = `Compare ${match.count} Indian & South Asian buffet restaurants in ${placeLabel} (${meta.label}). Check daily, weekend, and weekday lunch buffet schedules, ratings, and hours.`;

  return {
    title,
    description,
    openGraph: { title, description, type: "website", siteName: "BuffetFindr" },
    twitter: { card: "summary_large_image", title, description },
    alternates: { canonical: `https://www.buffetfindr.com/buffets/${region}/${citySlug}` },
  };
}

export default async function SuburbPage({
  params,
}: {
  params: Promise<{ region: string; city: string }>;
}) {
  const { region, city: citySlug } = await params;
  const meta = REGION_META[region];
  if (!meta || !REGION_DEFS[region]) notFound();

  const all = await getRegionBuffets(region);
  const allSuburbs = groupSuburbs(all, 1);
  const match = allSuburbs.find(g => g.slug === citySlug);
  if (!match) notFound();

  const summaries: RestaurantSummary[] = match.items.map(r => ({
    place_id: r.place_id,
    name: r.name,
    address: r.address ?? "",
    state: r.state ?? "",
    lat: r.lat,
    lng: r.lng,
    rating: r.rating,
    review_count: r.review_count,
    hours: Array.isArray(r.hours) ? r.hours : [],
    photo_refs: Array.isArray(r.photo_refs) ? r.photo_refs.slice(0, 1) : [],
    buffet_score: r.buffet_score,
    buffet_confidence: r.buffet_confidence,
    is_buffet: r.is_buffet,
    buffet_schedule: r.buffet_schedule ?? null,
  }));

  const placeLabel = match.state ? `${match.city}, ${match.state}` : match.city;
  const verifiedCount = summaries.filter(r => r.buffet_confidence === "HIGH").length;
  const dailyCount = summaries.filter(r => r.buffet_schedule === "BOTH").length;
  const weekendCount = summaries.filter(r => r.buffet_schedule === "WEEKEND_ONLY").length;

  const siblingSuburbs = groupSuburbs(all, 3)
    .filter(g => g.slug !== citySlug)
    .slice(0, 12);

  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Indian Buffets in ${placeLabel}`,
    description: `${summaries.length} Indian buffet restaurants in ${placeLabel}.`,
    numberOfItems: summaries.length,
    itemListElement: summaries.map((r, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `https://www.buffetfindr.com/restaurant/${r.place_id}`,
      name: r.name,
    })),
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "BuffetFindr", item: "https://www.buffetfindr.com" },
      { "@type": "ListItem", position: 2, name: "All Cities", item: "https://www.buffetfindr.com/buffets" },
      { "@type": "ListItem", position: 3, name: meta.label, item: `https://www.buffetfindr.com/buffets/${region}` },
      { "@type": "ListItem", position: 4, name: match.city, item: `https://www.buffetfindr.com/buffets/${region}/${citySlug}` },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(itemListLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbLd) }} />

      <div className="min-h-dvh bg-[var(--bg)] font-[family-name:var(--font-geist-sans)]">
        <header className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-[var(--border)] px-4 py-3 flex items-center gap-2 text-sm overflow-x-auto no-scrollbar">
          <Link href="/" className="flex items-center gap-2 text-[var(--muted)] hover:text-[var(--text)] transition-colors flex-shrink-0">
            <img src="/icon.png" alt="BuffetFindr" className="w-6 h-6 rounded-lg object-cover" />
            <span className="font-semibold">BuffetFindr</span>
          </Link>
          <span className="text-[var(--border)]">/</span>
          <Link href="/buffets" className="text-[var(--muted)] hover:text-[var(--text)] transition-colors flex-shrink-0">
            Cities
          </Link>
          <span className="text-[var(--border)]">/</span>
          <Link href={`/buffets/${region}`} className="text-[var(--muted)] hover:text-[var(--text)] transition-colors flex-shrink-0">
            {meta.label}
          </Link>
          <span className="text-[var(--border)]">/</span>
          <span className="font-semibold text-[var(--text)] truncate">{match.city}</span>
          <TryBeta look="header" href={`/v2/buffets/${region}`} />
        </header>
        <TryBeta look="strip" href={`/v2/buffets/${region}`} />

        <main className="max-w-2xl mx-auto px-4 py-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold text-[var(--text)] mb-2">
              Indian Buffets in {placeLabel}
            </h1>
            <p className="text-sm text-[var(--muted)] leading-relaxed">
              {summaries.length} Indian &amp; South Asian buffet {summaries.length === 1 ? "restaurant" : "restaurants"} in {placeLabel} ({meta.label}), with verified scores, Daily vs. Weekend schedules, hours, and directions.
            </p>

            <div className="grid grid-cols-3 gap-2.5 mt-4">
              <div className="rounded-xl bg-white border border-[var(--border)] px-3 py-2.5">
                <p className="text-lg font-bold text-[var(--text)]">{verifiedCount}</p>
                <p className="text-[11px] text-[var(--muted)]">Verified buffets</p>
              </div>
              <div className="rounded-xl bg-white border border-[var(--border)] px-3 py-2.5">
                <p className="text-lg font-bold text-green-700">{dailyCount}</p>
                <p className="text-[11px] text-[var(--muted)]">Daily buffet</p>
              </div>
              <div className="rounded-xl bg-white border border-[var(--border)] px-3 py-2.5">
                <p className="text-lg font-bold text-amber-700">{weekendCount}</p>
                <p className="text-[11px] text-[var(--muted)]">Weekend only</p>
              </div>
            </div>
          </div>

          <Link
            href={`/?region=${region}`}
            className="flex items-center justify-between rounded-2xl bg-brand-500 text-white px-5 py-4 mb-6 hover:bg-brand-600 transition-colors group"
          >
            <div>
              <p className="font-semibold text-sm">Open {meta.label} on the interactive map</p>
              <p className="text-xs text-white/80 mt-0.5">
                Explore all {all.length} buffets across {meta.label} with pins, clusters &amp; Near Me
              </p>
            </div>
            <ChevronRight size={18} className="group-hover:translate-x-0.5 transition-transform flex-shrink-0" />
          </Link>

          <RegionBuffetList buffets={summaries} region={region} />

          {siblingSuburbs.length > 0 && (
            <section className="mt-10 pt-6 border-t border-[var(--border)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  Nearby in {meta.label}
                </h2>
                <Link href={`/buffets/${region}`} className="text-xs font-semibold text-brand-500 hover:underline">
                  All {all.length} in {meta.label} →
                </Link>
              </div>
              <div className="flex flex-wrap gap-2">
                {siblingSuburbs.map(s => (
                  <Link
                    key={s.slug}
                    href={`/buffets/${region}/${s.slug}`}
                    className="rounded-full bg-white border border-[var(--border)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-brand-300 hover:text-brand-600 transition-colors"
                  >
                    {s.city} <span className="text-[var(--muted)]">({s.count})</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <p className="text-[11px] text-[var(--muted)] text-center mt-8 pb-4">
            Data sourced from Google Places ·{" "}
            <Link href={`/buffets/${region}`} className="underline">{meta.label}</Link> ·{" "}
            <Link href="/buffets" className="underline">All Cities</Link> ·{" "}
            <Link href="/for-restaurants" className="underline">For restaurants</Link> ·{" "}
            <Link href="/privacy" className="underline">Privacy</Link>
          </p>
        </main>
      </div>
      <SponsorBubble />
    </>
  );
}
