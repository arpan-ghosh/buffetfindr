// What search engines and link previews are told about each page. A page keeps its address
// when its design changes, so this stays the same too.
import type { Metadata } from "next";
import { REGION_META } from "@/lib/region-meta";
import { regionFor } from "@/lib/regions";
import type { Restaurant } from "@/lib/types";
import { cityFromAddress } from "@/lib/utils";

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

export const REGION_LABELS: Record<string, string> = {
  MD: "Maryland", VA: "Virginia", DC: "Washington DC", MA: "Massachusetts",
  NY: "New York",  PA: "Pennsylvania", NJ: "New Jersey", IL: "Illinois", WA: "Washington",
  CA: "California", TX: "Texas", FL: "Florida", GA: "Georgia", AZ: "Arizona", OH: "Ohio", KY: "Kentucky",
  NV: "Nevada", MI: "Michigan", MN: "Minnesota", CO: "Colorado", NC: "North Carolina", SC: "South Carolina",
  IN: "Indiana", OR: "Oregon", MO: "Missouri", KS: "Kansas", TN: "Tennessee", UT: "Utah", CT: "Connecticut", NH: "New Hampshire",
  WI: "Wisconsin", LA: "Louisiana", OK: "Oklahoma", NE: "Nebraska", NM: "New Mexico", AL: "Alabama",
  ON: "Ontario", BC: "British Columbia", AB: "Alberta", QC: "Quebec", MB: "Manitoba",
  UK: "United Kingdom", SG: "Singapore",
};

export const REGION_NAMES: Record<string, string> = {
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

export function restaurantMetadata(r: Restaurant | null, place_id: string): Metadata {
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

/** The restaurant, then the trail that leads to it. */
export function restaurantLd(r: Restaurant, place_id: string) {
  const city = cityFromAddress(r.address ?? "");
  const region = regionFor(r); // metros sharing a state are split by bounding box (lib/regions.ts)
  const addr = parseAddress(r.address ?? "");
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

  return [jsonLd, breadcrumbLd];
}

export function metroMetadata(region: string): Metadata {
  const config = REGION_META[region];
  if (!config) return { title: "Not Found | BuffetFindr" };

  const title = `Indian Buffets in ${config.label} | BuffetFindr`;
  const description = `Find the best Indian buffet restaurants in ${config.description}. Verified daily, weekend, and weekday lunch buffets with hours, ratings, and directions.`;
  const images = [`/buffets/${region}/opengraph-image`]; // drawn by app/buffets/[region]/opengraph-image.tsx
  return {
    title,
    description,
    openGraph: { title, description, images, type: "website", siteName: "BuffetFindr" },
    twitter: { card: "summary_large_image", title, description, images },
    alternates: { canonical: `https://www.buffetfindr.com/buffets/${region}` },
  };
}

/** The metro's list, then the trail that leads to it. `restaurants` come best first. */
export function metroLd(region: string, restaurants: { place_id: string; name: string }[]) {
  const config = REGION_META[region];
  const itemListLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Indian Buffets in ${config.label}`,
    description: `${restaurants.length} Indian buffet restaurants in ${config.description}.`,
    numberOfItems: restaurants.length,
    itemListElement: restaurants.slice(0, 50).map((r, i) => ({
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
      { "@type": "ListItem", position: 3, name: config.label, item: `https://www.buffetfindr.com/buffets/${region}` },
    ],
  };
  return [itemListLd, breadcrumbLd];
}

const OWNERS_TITLE = "For Restaurant Owners — Free Indian Buffet Listings | BuffetFindr";
const OWNERS_DESCRIPTION =
  "Your Indian buffet may already be listed on BuffetFindr for free, in the US, Canada, UK or Singapore. Find your restaurant, correct your buffet days and hours, or ask about our free 60-day pilot.";
const OWNERS_URL = "https://www.buffetfindr.com/for-restaurants";

export const ownersMetadata: Metadata = {
  title: OWNERS_TITLE,
  description: OWNERS_DESCRIPTION,
  openGraph: {
    title: OWNERS_TITLE,
    description: OWNERS_DESCRIPTION,
    url: OWNERS_URL,
    type: "website",
    siteName: "BuffetFindr",
    images: ["/opengraph-image"], // setting openGraph here drops the site-wide image otherwise
  },
  alternates: { canonical: OWNERS_URL },
};
