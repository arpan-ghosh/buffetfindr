import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMetro } from "@/components/v2/data";
import { SponsorNudge } from "@/components/v2/SponsorNudge";
import { Timetable } from "@/components/v2/Timetable";
import { CountView, SiteFooter, SiteHeader } from "@/components/v2/ui";
import { REGION_META } from "@/lib/region-meta";
import { REGION_DEFS, REGION_KEYS } from "@/lib/regions";
import { groupSuburbs, slugifyCity } from "@/lib/suburbs";
import { cityFromAddress } from "@/lib/utils";

export const revalidate = 2592000; // 30 days, like the current metro page
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ region: string }> };
const known = (region: string) => Object.hasOwn(REGION_DEFS, region) && Object.hasOwn(REGION_META, region);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { region } = await params;
  if (!known(region)) return { title: "Not found | BuffetFindr" };
  return {
    title: `Indian buffets in ${REGION_META[region].label}, day by day | BuffetFindr`,
    alternates: { canonical: `https://www.buffetfindr.com/buffets/${region}` },
  };
}

export default async function V2Metro({ params }: Props) {
  const { region } = await params;
  if (!known(region)) notFound();
  const meta = REGION_META[region];
  const rows = await getMetro(region);
  const suburbs = groupSuburbs(rows, 3).slice(0, 14).map(s => ({ slug: s.slug, name: s.city, count: s.count }));
  const suburbOf = Object.fromEntries(rows.map(r => [r.place_id, slugifyCity(cityFromAddress(r.address))]));
  const others = REGION_KEYS.filter(k => k !== region && REGION_META[k]?.group === meta.group);
  return (
    <>
      <CountView item={{ event: "region_view", region }} />
      <SiteHeader classic={`/buffets/${region}`} />
      <main className="bf-metro">
        <Timetable rows={rows} region={region} label={meta.label} description={meta.description} suburbs={suburbs} suburbOf={suburbOf} />
        {others.length > 0 && (
          <section className="bf-more">
            <h2>More in {meta.group === "United Kingdom" ? "the United Kingdom" : meta.group === "Canada" ? "Canada" : `the ${meta.group}`}</h2>
            <p>{others.map(k => <Link key={k} href={`/v2/buffets/${k}`}>{REGION_META[k].label}</Link>)}</p>
          </section>
        )}
      </main>
      <SiteFooter classic={`/buffets/${region}`} />
      <SponsorNudge />
    </>
  );
}
