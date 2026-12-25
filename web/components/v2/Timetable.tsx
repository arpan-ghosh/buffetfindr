"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Map as MapIcon, Search, X } from "lucide-react";
import { trackFilter, useTrackSearch } from "@/lib/analytics";
import { pinSponsors } from "@/lib/sponsored";
import type { RestaurantSummary } from "@/lib/types";
import { useSponsors } from "@/lib/use-sponsors";
import { shortLocation } from "@/lib/utils";
import { Claim, Photo, Rating, useNow } from "./ui";
import { DAYS, DAY_SHORT, answer, hoursOn, momentIn, patternLabel, weekOf } from "./when";

type Sort = "known" | "rating" | "reviews" | "score";
const PAN_TEXT = { on: "Buffet", off: "No buffet", closed: "Closed", unknown: "Not known" } as const;

/** A metro's week as a timetable: restaurants down the side, days across the top. */
export function Timetable({ rows, region, label, description, suburbs, suburbOf }: {
  rows: RestaurantSummary[]; region: string; label: string; description: string;
  suburbs: { slug: string; name: string; count: number }[]; suburbOf: Record<string, string>;
}) {
  const now = useNow();
  const [q, setQ] = useState("");
  const [day, setDay] = useState<number | null>(null);
  const [verified, setVerified] = useState(false);
  const [openNow, setOpenNow] = useState(false);
  const [suburb, setSuburb] = useState("");
  const [sort, setSort] = useState<Sort>("known");
  const today = now === null ? null : momentIn(rows[0]?.state, now).day;

  const running = useMemo(() => rows.filter(r => r.buffet_schedule !== "DISCONTINUED"), [rows]);
  const text = q.trim().toLowerCase();
  const before = useMemo(() => running.filter(r =>
    (!verified || r.buffet_confidence === "HIGH")
    && (!openNow || (now !== null && answer(r, now).door.kind === "open"))
    && (!suburb || suburbOf[r.place_id] === suburb)
    && (!text || `${r.name} ${r.address}`.toLowerCase().includes(text)),
  ), [running, verified, openNow, now, suburb, suburbOf, text]);
  const perDay = DAYS.map((_, i) => before.filter(r => weekOf(r)[i] === "on").length);
  const shown = useMemo(() => {
    const list = day === null ? [...before] : before.filter(r => weekOf(r)[day] === "on");
    if (sort === "rating") list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0));
    else if (sort === "reviews") list.sort((a, b) => (b.review_count ?? 0) - (a.review_count ?? 0));
    else if (sort === "known") list.sort((a, b) => Number(patternLabel(b) !== null) - Number(patternLabel(a) !== null)); // stable: evidence order within each
    return list;
  }, [before, day, sort]);
  const sponsors = useSponsors();
  const { rows: ordered, pinned } = useMemo(() => pinSponsors(shown, text ? [] : sponsors, region), [shown, text, sponsors, region]);
  const filtered = verified || openNow || !!suburb || day !== null;
  useTrackSearch(q, shown.length, "region_list", !filtered);

  const count = (s: string) => running.filter(r => r.buffet_schedule === s).length;
  const daily = count("BOTH"), weekend = count("WEEKEND_ONLY"), weekday = count("WEEKDAY_ONLY");
  const pick = (d: number) => { const next = day === d ? null : d; setDay(next); trackFilter("day", next === null ? "" : DAY_SHORT[next]); };

  return (
    <>
      <header className="bf-metro-head">
        <div>
          <h1>The buffet week in {label}</h1>
          <p>
            {running.length} buffets across {description}.{" "}
            {daily + weekend + weekday > 0
              ? `We know the days for ${daily + weekend + weekday}: ${daily} run daily, ${weekend} on weekends only and ${weekday} on weekdays only.`
              : "We don’t know which days they run yet, so call ahead."}
          </p>
        </div>
        <Link href={`/v2?region=${region}`} className="bf-btn is-main"><MapIcon size={18} aria-hidden="true" /> Open the map</Link>
      </header>

      <div className="bf-metro-tools">
        <label className="bf-filter"><Search size={18} aria-hidden="true" /><span className="bf-sr">Search this metro</span>
          <input type="search" value={q} placeholder="Name or suburb" onChange={e => setQ(e.target.value)} />
          {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search"><X size={18} aria-hidden="true" /></button>}
        </label>
        <button type="button" className="bf-chip" aria-pressed={openNow} onClick={() => { setOpenNow(!openNow); trackFilter("open_now", !openNow); }}>Open now</button>
        <button type="button" className="bf-chip" aria-pressed={verified} onClick={() => { setVerified(!verified); trackFilter("confidence", verified ? "" : "HIGH"); }}>Verified</button>
        {suburbs.length > 1 && (
          <label className="bf-sort"><span className="bf-sr">Suburb</span>
            <select value={suburb} onChange={e => setSuburb(e.target.value)}>
              <option value="">Every suburb</option>
              {suburbs.map(s => <option key={s.slug} value={s.slug}>{s.name} ({s.count})</option>)}
            </select>
          </label>
        )}
        <label className="bf-sort"><span className="bf-sr">Sort by</span>
          <select value={sort} onChange={e => { const v = e.target.value as Sort; setSort(v); trackFilter("sort", v === "known" ? "" : v); }}>
            <option value="known">Known days first</option>
            <option value="rating">Top rated</option>
            <option value="reviews">Most reviewed</option>
            <option value="score">Strongest evidence</option>
          </select>
        </label>
      </div>

      <table className="bf-timetable">
        <caption className="bf-sr">Buffet days in {label}. Choose a day to show only the buffets known to run then.</caption>
        <thead>
          <tr>
            <th scope="col"><span aria-live="polite">{shown.length} {shown.length === 1 ? "buffet" : "buffets"}{day !== null ? ` known on ${DAYS[day]}` : ""}</span></th>
            {DAYS.map((d, i) => (
              <th key={d} scope="col" className={today === i ? "is-today" : undefined}>
                <button type="button" aria-pressed={day === i} onClick={() => pick(i)} aria-label={`${d}: ${perDay[i]} known buffets`}><b>{DAY_SHORT[i]}</b><em>{perDay[i]}</em></button>
              </th>
            ))}
            <th scope="col" className="bf-tt-hours">Open {day !== null ? DAYS[day] : "today"}</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map(r => {
            const week = weekOf(r);
            const d = day ?? today;
            const hours = d === null ? null : hoursOn(r.hours, d);
            return (
              <tr key={r.place_id}>
                <th scope="row">
                  <Link href={`/v2/restaurant/${r.place_id}`}>
                    <Photo name={r.name} photo={r.photo_refs[0]} width={200} />
                    <span>
                      {pinned.has(r.place_id) && <span className="bf-sponsored">Sponsored</span>}
                      <b>{r.name}</b>
                      <span className="bf-row-facts"><Rating r={r} /><Claim level={r.buffet_confidence} /><span>{shortLocation(r.address, r.state)}</span></span>
                    </span>
                  </Link>
                </th>
                {week.map((p, i) => (
                  <td key={i} className={today === i ? "is-today" : undefined}><span className={`bf-pan is-${p}`} title={`${DAYS[i]}: ${PAN_TEXT[p]}`}><span className="bf-sr">{PAN_TEXT[p]}</span><b aria-hidden="true">{DAYS[i][0]}</b></span></td>
                ))}
                <td className="bf-tt-hours">{d === null ? "" : (hours ?? "Not listed").split(", ").map(s => <span key={s}>{s}</span>)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!shown.length && (
        <div className="bf-empty"><h2>Nothing matches</h2>
          <div><button type="button" className="bf-btn" onClick={() => { setQ(""); setDay(null); setVerified(false); setOpenNow(false); setSuburb(""); }}>Clear search and filters</button></div>
        </div>
      )}
      <p className="bf-key" aria-hidden="true">
        <span><i className="bf-pan is-on" /> Buffet</span><span><i className="bf-pan is-off" /> No buffet</span><span><i className="bf-pan is-closed" /> Restaurant closed</span><span><i className="bf-pan is-unknown" /> Days not known</span>
      </p>
      <p className="bf-fine">Buffet days come from recent reviews unless the restaurant has confirmed them. Hours are the restaurant’s opening hours, not buffet hours.</p>
    </>
  );
}
