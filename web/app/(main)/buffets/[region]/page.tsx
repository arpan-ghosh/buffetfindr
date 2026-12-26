import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getMetro } from "@/components/v2/data";
import { SponsorNudge } from "@/components/v2/SponsorNudge";
import { Timetable } from "@/components/v2/Timetable";
import { SiteFooter, SiteHeader } from "@/components/v2/ui";
import { jsonLdHtml } from "@/lib/json-ld";
import { REGION_META } from "@/lib/region-meta";
import { REGION_DEFS, REGION_KEYS } from "@/lib/regions";
import { metroLd, metroMetadata } from "@/lib/seo";
import { groupSuburbs, slugifyCity } from "@/lib/suburbs";
import { cityFromAddress } from "@/lib/utils";

export const revalidate = 2592000; // 30 days (ISR); admin changes and deployments refresh sooner
export const generateStaticParams = async () => [];

type Props = { params: Promise<{ region: string }> };
const known = (region: string) => Object.hasOwn(REGION_DEFS, region) && Object.hasOwn(REGION_META, region);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { region } = await params;
  return known(region) ? metroMetadata(region) : { title: "Not Found | BuffetFindr" };
}

export default async function MetroPage({ params }: Props) {
  const { region } = await params;
  if (!known(region)) notFound();
  const meta = REGION_META[region];
  const rows = await getMetro(region);
  const suburbs = groupSuburbs(rows, 3).slice(0, 14).map(s => ({ slug: s.slug, name: s.city, count: s.count }));
  const suburbOf = Object.fromEntries(rows.map(r => [r.place_id, slugifyCity(cityFromAddress(r.address))]));
  const others = REGION_KEYS.filter(k => k !== region && REGION_META[k]?.group === meta.group);
  return (
    <>
      {metroLd(region, rows).map((d, i) => <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(d) }} />)}
      <SiteHeader classic={`/old/buffets/${region}`} />
      <main className="bf-metro">
        <Timetable rows={rows} region={region} label={meta.label} description={meta.description} suburbs={suburbs} suburbOf={suburbOf} />
        {others.length > 0 && (
          <section className="bf-more">
            <h2>More in {meta.group === "United Kingdom" ? "the United Kingdom" : meta.group === "Canada" ? "Canada" : `the ${meta.group}`}</h2>
            <p>{others.map(k => <Link key={k} href={`/buffets/${k}`}>{REGION_META[k].label}</Link>)}</p>
          </section>
        )}
      </main>
      <SiteFooter classic={`/old/buffets/${region}`} />
      <SponsorNudge />
    </>
  );
}
