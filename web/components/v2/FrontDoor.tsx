"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LocateFixed } from "lucide-react";
import { MetroIndex, MetroSearch } from "./MetroSearch";
import { SiteFooter, metroLabel, type Metro } from "./ui";
import { DAYS, DAY_SHORT } from "./when";

export interface Tray { id: string; name: string; place: string; src: string }

/** First visit: pick a day by lifting the lid on it, then say where. */
export function FrontDoor({ metros, trays, total, locating, notice, onMetro, onNear, onName }: {
  metros: Metro[]; trays: Tray[]; total: string; locating: boolean; notice: string | null;
  onMetro: (key: string, day: number | null) => void; onNear: (day: number | null) => void; onName: (q: string) => void;
}) {
  const [today, setToday] = useState<number | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    const d = (new Date().getDay() + 6) % 7;
    setToday(d); setDay(d);
    try { setLast(localStorage.getItem("v2_metro")); } catch { /* no memory of the last visit */ }
  }, []);

  const picked = day === today ? null : day; // today is the default, not a filter
  const open = day === null ? null : trays[day % trays.length];

  return (
    <main className="bf-door">
      <section className="bf-door-top">
        <h1>Is the buffet on <span>{day === null || day === today ? "today" : DAYS[day]}?</span></h1>
        <p>{total} Indian and South Asian buffets in {metros.length} metro areas across the US, Canada, the UK and Singapore. See which days they run, and who’s open now.</p>
      </section>

      <div className="bf-trays" role="group" aria-label="Which day do you want to eat?">
        {DAYS.map((d, i) => {
          const t = trays[i % trays.length];
          return (
            <button key={d} type="button" className="bf-tray" aria-pressed={day === i} onClick={() => setDay(i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {t && <img src={t.src} alt="" decoding="async" />}
              <b><span className="bf-sr">{d}</span><span aria-hidden="true">{DAY_SHORT[i]}</span></b>
            </button>
          );
        })}
      </div>
      <p className="bf-tray-note">{open ? <>Pictured: <Link href={`/v2/restaurant/${open.id}`}>{open.name}</Link>, {open.place}</> : " "}</p>

      <section className="bf-door-go" aria-label="Where?">
        <button type="button" className="bf-btn is-main is-big" onClick={() => onNear(picked)} disabled={locating}>
          <LocateFixed size={20} aria-hidden="true" /> {locating ? "Finding you…" : "Buffets near me"}
        </button>
        {notice && <p role="alert" className="bf-error bf-door-notice">{notice}</p>}
        <MetroSearch metros={metros} onMetro={k => onMetro(k, picked)} onName={onName} />
      </section>
      {last && metros.some(m => m.key === last) && (
        <button type="button" className="bf-again" onClick={() => onMetro(last, picked)}>Back to {metroLabel(last)} <ArrowRight size={18} aria-hidden="true" /></button>
      )}

      <section className="bf-door-index">
        <h2>Pick your metro</h2>
        <MetroIndex metros={metros} onMetro={k => onMetro(k, picked)} />
      </section>
      <SiteFooter />
    </main>
  );
}
