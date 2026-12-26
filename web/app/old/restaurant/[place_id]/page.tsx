import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { neon } from "@neondatabase/serverless";
import { Star, MapPin, Phone, Clock, Navigation2, Globe, ChevronLeft } from "lucide-react";
import Link from "next/link";
import type { Restaurant } from "@/lib/types";
import { cityFromAddress } from "@/lib/utils";
import { ConfirmedBuffet, confirmedDays } from "@/components/ConfirmedBuffet";
import { HoursRows, OpenBadge } from "@/components/LiveHours";
import { regionFor, ALL_REGION_FILES } from "@/lib/regions";
import { snapshotBuffets } from "@/lib/snapshot";
import { TrackedOutboundLink } from "@/components/TrackedOutboundLink";
import { RestaurantChat } from "@/components/RestaurantChat";
import { keepBriefly } from "@/lib/cache";
import { REGION_LABELS, REGION_NAMES, restaurantMetadata } from "@/lib/seo";
import { SponsorBubble } from "@/components/SponsorBubble";
import { NewSiteLink } from "@/components/NewSiteLink";

export const revalidate = 2592000; // 30 days (ISR); admin changes and deployments refresh sooner
// None are built up front; each page is cached after its first visit. Without this, Next
// renders the route on every visit.
export const generateStaticParams = async () => [];

const DAY_ORDER = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

async function getRestaurant(placeId: string): Promise<Restaurant | null> {
  try {
    const sql = neon(process.env.DATABASE_URL!);
    const rows = await sql`SELECT * FROM restaurants WHERE place_id = ${placeId} AND is_buffet = true LIMIT 1`;
    return (rows[0] as unknown as Restaurant) ?? null;
  } catch (err) {
    console.error("[restaurant] DB failed, using JSON snapshot:", err instanceof Error ? err.message : err);
    await keepBriefly();
    return snapshotBuffets(ALL_REGION_FILES).find(r => r.place_id === placeId) ?? null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ place_id: string }> }): Promise<Metadata> {
  const { place_id } = await params;
  return restaurantMetadata(await getRestaurant(place_id), place_id);
}

export default async function RestaurantPage({ params }: { params: Promise<{ place_id: string }> }) {
  const { place_id } = await params;
  const r = await getRestaurant(place_id);
  if (!r) notFound();

  const city      = cityFromAddress(r.address ?? "");
  const region    = regionFor(r); // metros sharing a state are split by bounding box (lib/regions.ts)
  const photos    = r.photo_refs?.slice(0, 5) ?? [];
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(r.address ?? r.name)}`;
  const mapsUrl   = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.name)}&query_place_id=${place_id}`;
  const buffetDays = confirmedDays(r); // exact, so it replaces the approximate badges
  const hours     = DAY_ORDER.map(d => r.hours?.find(h => h.startsWith(d)) ?? `${d}: Closed`);

  return (
    <>
      <div className="min-h-dvh bg-[var(--bg)] font-[family-name:var(--font-geist-sans)]">

        {/* Header */}
        <header className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-[var(--border)] px-4 py-3 flex items-center gap-3">
          <Link href="/old" className="flex items-center gap-2 text-sm text-[var(--muted)] hover:text-[var(--text)] transition-colors">
            <ChevronLeft size={16} />
            <img src="/icon.png" alt="BuffetFindr" className="w-6 h-6 rounded-lg object-cover" />
            <span className="font-semibold">BuffetFindr</span>
          </Link>
          <span className="text-[var(--border)]">/</span>
          <Link href="/buffets" className="text-sm text-[var(--muted)] hover:text-[var(--text)] transition-colors">
            Cities
          </Link>
          {region && (
            <>
              <span className="text-[var(--border)]">/</span>
              <Link href={`/old/buffets/${region}`} className="text-sm text-[var(--muted)] hover:text-[var(--text)] transition-colors">
                {REGION_NAMES[region]}
              </Link>
            </>
          )}
          <NewSiteLink look="header" href={`/restaurant/${r.place_id}`} />
        </header>
        <NewSiteLink look="strip" href={`/restaurant/${r.place_id}`} />

        {/* Hero */}
        <div className="relative h-56 sm:h-72 bg-gradient-to-br from-orange-100 to-amber-50 overflow-hidden">
          <div className="absolute inset-0 flex items-center justify-center text-7xl select-none">🍛</div>
          {photos[0] && (
            <img
              src={`/api/photo?ref=${encodeURIComponent(photos[0])}&w=800`}
              alt={r.name}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute bottom-4 left-4 flex gap-2 flex-wrap">
            <OpenBadge hours={r.hours ?? []} state={r.state} />
            {r.buffet_confidence === "HIGH" && <span className="badge bg-brand-500 text-white shadow">Verified Buffet</span>}
            {buffetDays && <span className="badge bg-green-600 text-white shadow">Buffet {buffetDays}</span>}
            {!buffetDays && r.buffet_schedule === "BOTH" && <span className="badge bg-green-600 text-white shadow">Buffet Daily</span>}
            {!buffetDays && r.buffet_schedule === "WEEKEND_ONLY" && <span className="badge bg-[var(--gold)] text-white shadow">Weekend Buffet Only</span>}
            {!buffetDays && r.buffet_schedule === "WEEKDAY_ONLY" && <span className="badge bg-amber-500 text-white shadow">Weekday Buffet Only</span>}
            {r.buffet_schedule === "DISCONTINUED" && <span className="badge bg-red-600 text-white shadow">Buffet Discontinued</span>}
          </div>
        </div>

        {/* Photo strip */}
        {photos.length > 1 && (
          <div className="flex gap-2 px-4 py-2 overflow-x-auto bg-white border-b border-[var(--border)]">
            {photos.slice(1).map((ref, i) => (
              <div key={i} className="h-16 w-24 flex-shrink-0 rounded-xl overflow-hidden bg-gray-100">
                <img src={`/api/photo?ref=${encodeURIComponent(ref)}&w=200&i=${i + 1}`} alt="" className="h-full w-full object-cover" loading="lazy" />
              </div>
            ))}
          </div>
        )}

        {/* Content */}
        <div className="max-w-2xl mx-auto px-4 py-6 flex flex-col gap-6">

          {/* Name + rating */}
          <div>
            <h1 className="text-2xl font-bold text-[var(--text)] leading-tight">{r.name}</h1>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              {r.rating && (
                <div className="flex items-center gap-1">
                  <Star size={14} className="fill-amber-400 text-amber-400" />
                  <span className="font-semibold text-sm">{r.rating}</span>
                  {r.review_count && <span className="text-xs text-[var(--muted)]">({r.review_count.toLocaleString()} reviews)</span>}
                </div>
              )}
              <span className={`badge ${r.buffet_confidence === "HIGH" ? "badge-high" : "badge-medium"}`}>
                {r.buffet_confidence === "HIGH" ? "Verified buffet" : "Likely buffet"}
              </span>
            </div>
          </div>

          <ConfirmedBuffet restaurant={r} />

          {/* Action buttons */}
          <div className="flex gap-2 flex-wrap">
            <TrackedOutboundLink action="directions" restaurantId={r.place_id} address={r.address} state={r.state}
              href={directionsUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-xl bg-brand-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 transition-colors">
              <Navigation2 size={14} /> Directions
            </TrackedOutboundLink>
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--text)] hover:bg-gray-50 transition-colors">
              <img src="/google-maps-icon.svg" alt="" className="h-4 w-4" /> Google Maps
            </a>
            {r.phone && (
              <TrackedOutboundLink action="phone" restaurantId={r.place_id} address={r.address} state={r.state}
                href={`tel:${r.phone}`}
                className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--text)] hover:bg-gray-50 transition-colors">
                <Phone size={14} /> Call
              </TrackedOutboundLink>
            )}
            {r.website && (
              <TrackedOutboundLink action="website" restaurantId={r.place_id} address={r.address} state={r.state}
                href={r.website} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--text)] hover:bg-gray-50 transition-colors">
                <Globe size={14} /> Website
              </TrackedOutboundLink>
            )}
          </div>

          {/* Address */}
          <div className="flex gap-3 items-start p-4 rounded-2xl bg-white border border-[var(--border)]">
            <MapPin size={16} className="text-brand-500 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium text-[var(--text)]">{r.address}</p>
              <p className="text-xs text-[var(--muted)] mt-0.5">{r.state === "SG" ? city : `${city}, ${REGION_LABELS[r.state] ?? r.state}`}</p>
            </div>
          </div>

          <RestaurantChat placeId={r.place_id} name={r.name} />

          {/* Hours */}
          {r.hours?.length > 0 && ( // without this, unknown hours read as "Closed" all week
            <div className="p-4 rounded-2xl bg-white border border-[var(--border)]">
              <div className="flex items-center gap-2 mb-3">
                <Clock size={15} className="text-[var(--muted)]" />
                <p className="text-sm font-semibold text-[var(--text)]">Hours</p>
              </div>
              <HoursRows lines={hours} state={r.state} />
            </div>
          )}

          {/* Buffet evidence */}
          {r.buffet_evidence?.length > 0 && (
            <div className="p-4 rounded-2xl bg-white border border-[var(--border)]">
              <p className="text-sm font-semibold text-[var(--text)] mb-2">Why we listed this as a buffet</p>
              <ul className="flex flex-col gap-1.5">
                {r.buffet_evidence.map((e, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-[var(--muted)]">
                    <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-brand-400" />
                    {e}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Back to map CTA */}
          <div className="rounded-2xl border border-[var(--border)] bg-white p-5 text-center">
            <p className="text-sm text-[var(--muted)] mb-3">Find more Indian buffets near you</p>
            <Link href="/old" className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 transition-colors">
              Open BuffetFindr Map →
            </Link>
          </div>

          <p className="text-[11px] text-[var(--muted)] text-center pb-4">
            Data sourced from Google Places ·{" "}
            <Link href="/old/for-restaurants" className="underline">For restaurants</Link> ·{" "}
            <Link href="/privacy" className="underline">Privacy</Link>
          </p>
        </div>
      </div>
      <SponsorBubble />
    </>
  );
}
