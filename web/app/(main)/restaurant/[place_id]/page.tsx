import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlacePage } from "@/components/v2/PlacePage";
import { getMetro, getPlace } from "@/components/v2/data";
import { SiteFooter, SiteHeader } from "@/components/v2/ui";
import { SponsorNudge } from "@/components/v2/SponsorNudge";
import { distanceMiles } from "@/lib/cluster";
import { jsonLdHtml } from "@/lib/json-ld";
import { REGION_META } from "@/lib/region-meta";
import { regionFor } from "@/lib/regions";
import { restaurantLd, restaurantMetadata } from "@/lib/seo";

export const revalidate = 2592000; // 30 days (ISR); admin changes and deployments refresh sooner
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ place_id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { place_id } = await params;
  return restaurantMetadata(await getPlace(place_id), place_id);
}

export default async function RestaurantPage({ params }: Props) {
  const { place_id } = await params;
  const r = await getPlace(place_id);
  if (!r) notFound();
  const region = regionFor(r);
  const near = region && r.lat && r.lng
    ? (await getMetro(region))
        .filter(x => x.place_id !== place_id && x.buffet_schedule !== "DISCONTINUED" && x.lat && x.lng)
        .map(x => ({ r: x, miles: distanceMiles(r.lat, r.lng, x.lat, x.lng) }))
        .sort((a, b) => a.miles - b.miles).slice(0, 4)
    : [];
  return (
    <>
      {restaurantLd(r, place_id).map((d, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(d) }} />)}
      <SiteHeader classic={`/old/restaurant/${place_id}`} />
      <main className="bf-place-page">
        {region && <p className="bf-crumb"><Link href={`/buffets/${region}`}>{REGION_META[region].label}</Link></p>}
        <PlacePage r={r} near={near} region={region} />
      </main>
      <SiteFooter classic={`/old/restaurant/${place_id}`} />
      <SponsorNudge />
    </>
  );
}
