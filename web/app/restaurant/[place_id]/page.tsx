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
import { jsonLdHtml } from "@/lib/json-ld";
import { SponsorBubble } from "@/components/SponsorBubble";
import { TryBeta } from "@/components/TryBeta";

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

const PRICE_RANGE: Record<string, string> = {
  PRICE_LEVEL_INEXPENSIVE: "$",
  PRICE_LEVEL_MODERATE: "$$",
  PRICE_LEVEL_EXPENSIVE: "$$$",
  PRICE_LEVEL_VERY_EXPENSIVE: "$$$$",
};

const CANADA_PROVINCES = new Set(["ON", "BC", "AB", "QC", "MB", "SK", "NS", "NB", "NL", "PE"]);
const UK_POSTCODE_CAPTURE_RE = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})$/i;

function parseAddress(address: string) {
  const parts = address.split(",").map(s => s.trim()).filter(Boolean);
  const last = parts[parts.length - 1] ?? "";
  const sg = last.match(/\bSingapore(?:\s+(\d{6}))?$/);
  if (sg) {
    const street = parts.slice(0, -1).join(", ");
    return { street, city: "Singapore", state: "SG", postalCode: sg[1] ?? "" };
  }
  if (last === "UK" || last === "United Kingdom") {
    const street = parts[0] ?? "";
    const townPart = parts[parts.length - 2] ?? "";
    const m = townPart.match(UK_POSTCODE_CAPTURE_RE);
    const postalCode = m ? m[1] : "";
    const city = (m ? townPart.slice(0, m.index).trim() : townPart) || parts[parts.length - 3] || "";
    return { street, city, state: "UK", postalCode };
  }
  const street = parts[0] ?? "";
  const city   = parts[1] ?? "";
  const stateZip = parts[2] ?? "";
  const [state, ...postalParts] = stateZip.split(" ");
  return { street, city, state: state ?? "", postalCode: postalParts.join(" ") };
}

const REGION_LABELS: Record<string, string> = {
  MD: "Maryland", VA: "Virginia", DC: "Washington DC", MA: "Massachusetts",
  NY: "New York",  PA: "Pennsylvania", NJ: "New Jersey", IL: "Illinois", WA: "Washington",
  CA: "California", TX: "Texas", FL: "Florida", GA: "Georgia", AZ: "Arizona", OH: "Ohio", KY: "Kentucky",
  NV: "Nevada", MI: "Michigan", MN: "Minnesota", CO: "Colorado", NC: "North Carolina", SC: "South Carolina",
  IN: "Indiana", OR: "Oregon", MO: "Missouri", KS: "Kansas", TN: "Tennessee", UT: "Utah", CT: "Connecticut", NH: "New Hampshire",
  WI: "Wisconsin", LA: "Louisiana", OK: "Oklahoma", NE: "Nebraska", NM: "New Mexico", AL: "Alabama",
  ON: "Ontario", BC: "British Columbia", AB: "Alberta", QC: "Quebec", MB: "Manitoba",
  UK: "United Kingdom", SG: "Singapore",
};

const REGION_NAMES: Record<string, string> = {
  dmv: "DMV Area", boston: "Boston", nyc: "NYC", philly: "Philly",
  nj: "New Jersey", chicago: "Chicago", seattle: "Seattle",
  la: "Los Angeles", dallas: "Dallas", houston: "Houston", miami: "Miami", atlanta: "Atlanta",
  bayarea: "Bay Area", phoenix: "Phoenix", columbus: "Columbus", cincinnati: "Cincinnati", cleveland: "Cleveland",
  austin: "Austin", sanantonio: "San Antonio", sandiego: "San Diego", sacramento: "Sacramento",
  lasvegas: "Las Vegas", detroit: "Detroit", minneapolis: "Twin Cities", denver: "Denver",
  tampa: "Tampa Bay", orlando: "Orlando", charlotte: "Charlotte", raleigh: "Raleigh–Durham",
  indianapolis: "Indianapolis", pittsburgh: "Pittsburgh", portland: "Portland", stlouis: "St. Louis",
  kansascity: "Kansas City", nashville: "Nashville", saltlakecity: "Salt Lake City", ct: "Connecticut", nh: "New Hampshire",
  milwaukee: "Milwaukee", jacksonville: "Jacksonville", centralvalley: "Central Valley",
  upstateny: "Upstate NY", neworleans: "New Orleans", oklahomacity: "Oklahoma City",
  louisville: "Louisville", memphis: "Memphis", omaha: "Omaha",
  tucson: "Tucson", albuquerque: "Albuquerque", birmingham: "Birmingham, AL",
  toronto: "Toronto & GTA", vancouver: "Vancouver & Surrey", calgary: "Calgary",
  edmonton: "Edmonton", ottawa: "Ottawa", montreal: "Montreal", winnipeg: "Winnipeg",
  london: "London", birminghamuk: "Birmingham, UK", manchester: "Manchester",
  leeds: "Leeds & Bradford", leicester: "Leicester & East Midlands",
  glasgow: "Glasgow", edinburgh: "Edinburgh", liverpool: "Liverpool",
  bristol: "Bristol & Cardiff", newcastle: "Newcastle",
  singapore: "Singapore",
};

export async function generateMetadata({ params }: { params: Promise<{ place_id: string }> }): Promise<Metadata> {
  const { place_id } = await params;
  const r = await getRestaurant(place_id);
  if (!r) return { title: "Restaurant Not Found | BuffetFindr" };

  const city = cityFromAddress(r.address ?? "");
  const region = REGION_LABELS[r.state] ?? r.state;
  const cityState = r.state === "SG"; // avoid "Singapore, Singapore"
  const title = `${r.name} — Indian Buffet in ${cityState ? city : `${city}, ${r.state}`} | BuffetFindr`;
  const description = `${r.name} is an Indian buffet restaurant in ${cityState ? city : `${city}, ${region}`}. ${r.rating ? `Rated ${r.rating}/5 from ${r.review_count?.toLocaleString()} reviews. ` : ""}Find hours, photos, and directions.`;
  // Use our free generated OG card instead of /api/photo so social bots & crawlers
  // never trigger paid Google Places GetPhotoMedia calls.
  const ogImage = "https://www.buffetfindr.com/opengraph-image";

  return {
    title,
    description,
    openGraph: { title, description, images: [ogImage], type: "website", siteName: "BuffetFindr" },
    twitter:   { card: "summary_large_image", title, description, images: [ogImage] },
    alternates: { canonical: `https://www.buffetfindr.com/restaurant/${place_id}` },
  };
}

export default async function RestaurantPage({ params }: { params: Promise<{ place_id: string }> }) {
  const { place_id } = await params;
  const r = await getRestaurant(place_id);
  if (!r) notFound();

  const city      = cityFromAddress(r.address ?? "");
  const region    = regionFor(r); // metros sharing a state are split by bounding box (lib/regions.ts)
  const addr      = parseAddress(r.address ?? "");
  const photos    = r.photo_refs?.slice(0, 5) ?? [];
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(r.address ?? r.name)}`;
  const mapsUrl   = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.name)}&query_place_id=${place_id}`;
  const buffetDays = confirmedDays(r); // exact, so it replaces the approximate badges
  const hours     = DAY_ORDER.map(d => r.hours?.find(h => h.startsWith(d)) ?? `${d}: Closed`);

  // Exact values, not substrings: "PRICE_LEVEL_INEXPENSIVE" contains "EXPENSIVE".
  const priceRange = PRICE_RANGE[r.price_level ?? ""];
  const breadcrumbs = [
    { name: "BuffetFindr", item: "https://www.buffetfindr.com" },
    { name: "All Cities", item: "https://www.buffetfindr.com/buffets" },
    ...(region ? [{ name: REGION_NAMES[region], item: `https://www.buffetfindr.com/buffets/${region}` }] : []),
    { name: r.name, item: `https://www.buffetfindr.com/restaurant/${place_id}` },
  ];
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbs.map((b, i) => ({ "@type": "ListItem", position: i + 1, ...b })),
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: r.name,
    address: {
      "@type": "PostalAddress",
      streetAddress: addr.street,
      addressLocality: addr.city || city,
      ...(r.state === "UK" ? {} : { addressRegion: r.state }), // "UK" is a country, not a region
      postalCode: addr.postalCode,
      addressCountry:
        (r.state ?? "").toUpperCase() === "UK"
          ? "GB"
          : (r.state ?? "").toUpperCase() === "SG"
            ? "SG"
            : CANADA_PROVINCES.has((r.state ?? "").toUpperCase())
            ? "CA"
            : "US",
    },
    ...(r.phone   ? { telephone: r.phone }   : {}),
    ...(r.website ? { url: r.website }       : {}),
    ...(r.lat && r.lng ? { geo: { "@type": "GeoCoordinates", latitude: r.lat, longitude: r.lng } } : {}),
    ...(r.rating  ? { aggregateRating: { "@type": "AggregateRating", ratingValue: String(r.rating), reviewCount: String(r.review_count ?? 0) } } : {}),
    servesCuisine: "Indian",
    ...(priceRange ? { priceRange } : {}),
    image: "https://www.buffetfindr.com/opengraph-image",
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(breadcrumbLd) }} />

      <div className="min-h-dvh bg-[var(--bg)] font-[family-name:var(--font-geist-sans)]">

        {/* Header */}
        <header className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-[var(--border)] px-4 py-3 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2 text-sm text-[var(--muted)] hover:text-[var(--text)] transition-colors">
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
              <Link href={`/buffets/${region}`} className="text-sm text-[var(--muted)] hover:text-[var(--text)] transition-colors">
                {REGION_NAMES[region]}
              </Link>
            </>
          )}
          <TryBeta look="header" href={`/v2/restaurant/${r.place_id}`} />
        </header>
        <TryBeta look="strip" href={`/v2/restaurant/${r.place_id}`} />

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
            <Link href="/" className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 transition-colors">
              Open BuffetFindr Map →
            </Link>
          </div>

          <p className="text-[11px] text-[var(--muted)] text-center pb-4">
            Data sourced from Google Places ·{" "}
            <Link href="/for-restaurants" className="underline">For restaurants</Link> ·{" "}
            <Link href="/privacy" className="underline">Privacy</Link>
          </p>
        </div>
      </div>
      <SponsorBubble />
    </>
  );
}
