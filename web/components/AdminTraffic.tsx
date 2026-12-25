"use client";

import { REGION_META } from "@/lib/region-meta";
import { CARD, DailyBars, Empty, ErrorNote, Loading, PeriodPicker, formatDay, useAdminData, type Days } from "./admin-ui";

type Daily = Record<"page_views" | "listing_views" | "directions" | "phone" | "website" | "searches" | "zero_searches", number> & { day: string };
interface Traffic {
  firstDay: string | null;
  daily: Daily[];
  places: { place_id: string; name: string | null; address: string | null; views: number; directions: number; phone: number; website: number }[];
  metros: { region: string; metro_views: number; listing_views: number; clicks: number }[];
  terms: { term: string; searches: number; zero_results: number }[];
  hiddenTerms: number;
  minTermSearches: number;
  retentionDays: number;
}

const BAR = "#C94A1F";

export function AdminTraffic({ days, onDays, onSignedOut, onOpenListing, refreshKey }: {
  days: Days; onDays: (d: Days) => void; onSignedOut: () => void; onOpenListing: (placeId: string) => void; refreshKey: number;
}) {
  const { data, error } = useAdminData<Traffic>(`/api/admin/traffic?days=${days}`, onSignedOut, refreshKey);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Loading />;

  const sum = (key: keyof Omit<Daily, "day">) => data.daily.reduce((n, d) => n + d[key], 0);
  const labels = data.daily.map(d => d.day);
  const num = (n: number) => n.toLocaleString("en-US");
  const clicks = sum("directions") + sum("phone") + sum("website");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Last {days} days</h2>
        <PeriodPicker value={days} onChange={onDays} />
      </div>
      <ErrorNote>{error}</ErrorNote>
      <p className="text-xs leading-relaxed text-[#6F5140]">
        {data.firstDay ? `Counted since ${formatDay(data.firstDay, true)}; earlier days show 0.` : "Nothing counted yet. Counting starts when this dashboard goes live."}{" "}
        These are actions, not different people, and visits from browsers that have signed in here aren’t counted. Known bots are left out, and some browsers block counting, so treat the
        numbers as close, not exact. The iPhone app isn&rsquo;t included. Vercel&rsquo;s Analytics page has visitor estimates and older data.
      </p>

      <DailyBars title="Page views per day" days={labels} series={[{ label: "Page views", color: BAR, values: data.daily.map(d => d.page_views) }]} />
      <DailyBars title="Clicks to restaurants per day" days={labels} series={[{ label: "Clicks", color: BAR, values: data.daily.map(d => d.directions + d.phone + d.website) }]} />

      <dl className={`${CARD} grid grid-cols-2 gap-x-4 gap-y-3 text-xs sm:grid-cols-4`}>
        {([["Restaurant views", sum("listing_views")], ["Directions", sum("directions")], ["Call", sum("phone")], ["Website", sum("website")],
          ["All clicks", clicks], ["Searches", sum("searches")], ["Searches that found nothing", sum("zero_searches")]] as [string, number][])
          .map(([label, n]) => <div key={label} className="flex flex-col-reverse justify-end"><dt>{label}</dt><dd className="text-lg font-bold tabular-nums">{num(n)}</dd></div>)}
      </dl>

      <Table title="Top restaurants" empty="No restaurant views yet." columns={["Views", "Directions", "Call", "Website"]}
        rows={data.places.map(p => ({
          key: p.place_id,
          name: (
            <button type="button" onClick={() => onOpenListing(p.place_id)} className="text-left">
              <span className="font-semibold text-brand-600 underline">{p.name ?? "Unknown restaurant"}</span>
              <span className="block text-[11px] text-[#6F5140]">{p.address}</span>
            </button>
          ),
          values: [p.views, p.directions, p.phone, p.website],
        }))} />
      <Table title="Top metro areas" empty="No metro areas viewed yet." columns={["Metro views", "Restaurant views", "Clicks"]}
        note="Metro views are metro pages opened and metros picked on the home page."
        rows={data.metros.map(m => ({ key: m.region, name: REGION_META[m.region]?.label ?? m.region, values: [m.metro_views, m.listing_views, m.clicks] }))} />
      <Table title="What people searched for" empty="No search words to show yet." columns={["Searches", "Found nothing"]}
        note={`Words searched at least ${data.minTermSearches} times in this period.${data.hiddenTerms ? ` ${num(data.hiddenTerms)} rarer ${data.hiddenTerms === 1 ? "one is" : "ones are"} hidden.` : ""} Searches with numbers or an @ sign and long phrases are never recorded. Words are deleted after ${data.retentionDays} days.`}
        rows={data.terms.map(t => ({ key: t.term, name: t.term, values: [t.searches, t.zero_results] }))} />
    </div>
  );
}

function Table({ title, note, empty, columns, rows }: {
  title: string; note?: string; empty: string; columns: string[]; rows: { key: string; name: React.ReactNode; values: number[] }[];
}) {
  return (
    <section>
      <h2 className="mb-1 mt-2 text-sm font-bold">{title}</h2>
      {note && <p className="mb-2 text-xs text-[#6F5140]">{note}</p>}
      {rows.length === 0 ? <Empty>{empty}</Empty> : (
        <div className={`${CARD} max-h-[28rem] overflow-auto !py-2`}>
          <table className="w-full text-xs">
            <thead>
              <tr><th scope="col" className="py-2 text-left"><span className="sr-only">Name</span></th>{columns.map(c => <th key={c} scope="col" className="py-2 pl-3 text-right align-bottom">{c}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.key} className="border-t border-[var(--border)]">
                  <th scope="row" className="break-words py-2 text-left font-normal">{r.name}</th>
                  {r.values.map((v, i) => <td key={columns[i]} className="py-2 pl-3 text-right align-top tabular-nums">{v.toLocaleString("en-US")}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
