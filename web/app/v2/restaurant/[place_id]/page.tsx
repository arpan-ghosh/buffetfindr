import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlacePage } from "@/components/v2/PlacePage";
import { getMetro, getPlace } from "@/components/v2/data";
import { CountView, SiteFooter, SiteHeader } from "@/components/v2/ui";
import { SponsorNudge } from "@/components/v2/SponsorNudge";
import { distanceMiles } from "@/lib/cluster";
import { REGION_META } from "@/lib/region-meta";
import { regionFor } from "@/lib/regions";
import { shortLocation } from "@/lib/utils";

export const revalidate = 2592000; // 30 days, like the current restaurant page
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ place_id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { place_id } = await params;
  const r = await getPlace(place_id);
  if (!r) return { title: "Restaurant not found | BuffetFindr" };
  return {
    title: `${r.name}, ${shortLocation(r.address ?? "", r.state)}: is the buffet on? | BuffetFindr`,
    alternates: { canonical: `https://www.buffetfindr.com/restaurant/${place_id}` },
  };
}

export default async function V2Restaurant({ params }: Props) {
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
      <CountView item={{ event: "listing_view", place: place_id }} />
      <SiteHeader classic={`/restaurant/${place_id}`} />
      <main className="bf-place-page">
        {region && <p className="bf-crumb"><Link href={`/v2/buffets/${region}`}>{REGION_META[region].label}</Link></p>}
        <PlacePage r={r} near={near} region={region} />
      </main>
      <SiteFooter classic={`/restaurant/${place_id}`} />
      <SponsorNudge />
    </>
  );
}
