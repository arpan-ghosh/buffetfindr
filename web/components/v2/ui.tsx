"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { BadgeCheck, CircleHelp, Star } from "lucide-react";
import { REGION_META } from "@/lib/region-meta";
import { recordEvent } from "@/lib/record-event";
import type { EventItem } from "@/lib/site-events";
import type { RestaurantSummary } from "@/lib/types";
import { photoUrl } from "@/lib/utils";
import { DAYS, type Pan } from "./when";

export interface Metro { key: string; label: string; group: string; count: number; lat: number; lng: number }

export const metroLabel = (key: string) => REGION_META[key]?.label ?? key;

/** The time, refreshed each minute. Null until the browser takes over: pages are cached 30 days. */
export function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 60_000);
    const onShow = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onShow); };
  }, []);
  return now;
}

/** Null on the server and during the first paint. */
export function useMedia(query: string): boolean | null {
  return useSyncExternalStore(
    cb => { const m = window.matchMedia(query); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(query).matches,
    () => null,
  );
}

/** Pages under /v2 aren't recognised by the site-wide counter, so they report themselves. */
export function CountView({ item }: { item: EventItem }) {
  const key = JSON.stringify(item);
  useEffect(() => { recordEvent(JSON.parse(key) as EventItem); }, [key]);
  return null;
}

// ── Brand ─────────────────────────────────────────────────────────────────────

/** A steam-table pan, seen from above, with steam coming off it. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" className="bf-mark">
      <path d="M9 1.5c-2 2 2 3.5 0 6M14 1.5c-2 2 2 3.5 0 6M19 1.5c-2 2 2 3.5 0 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="1.5" y="10.5" width="25" height="16" rx="4" fill="var(--turmeric)" stroke="currentColor" strokeWidth="2" />
      <path d="M6 15.5h16M6 21.5h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity=".28" />
    </svg>
  );
}

export function Brand({ onClick }: { onClick?: () => void }) {
  const inner = <><Mark /> <span>BuffetFindr</span></>;
  return onClick
    ? <button type="button" className="bf-brand" onClick={onClick}>{inner}</button>
    : <Link href="/v2" className="bf-brand">{inner}</Link>;
}

export function SiteHeader({ classic = "/", children }: { classic?: string; children?: React.ReactNode }) {
  return (
    <header className="bf-top">
      <Brand />
      {children}
      <nav aria-label="Main" className="bf-nav">
        <Link href="/v2?region=all">Map of metros</Link>
        <Link href="/v2/for-restaurants">For restaurants</Link>
        <a href={classic} className="bf-nav-back">Current site</a>
      </nav>
    </header>
  );
}

export function SiteFooter({ classic = "/" }: { classic?: string }) {
  return (
    <footer className="bf-foot">
      <p>You’re trying a new design. <a href={classic}>Back to the current site</a></p>
      <p>
        <Link href="/v2/for-restaurants">For restaurants</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/blog">Blog</Link>
      </p>
      <p className="bf-foot-small">Listings come from Google Places. BuffetFindr is operated by Community AI, LLC.</p>
    </footer>
  );
}

// ── The week ──────────────────────────────────────────────────────────────────

const PAN_WORD: Record<Pan, string> = { on: "buffet", off: "no buffet", closed: "closed", unknown: "not known" };

/** Seven pans, Monday to Sunday: full on buffet days. `today` gets a marker under it. */
export function Week({ week, today, size = "s" }: { week: Pan[]; today?: number | null; size?: "s" | "l" }) {
  const known = week.some(p => p === "on" || p === "off");
  const label = known
    ? `Buffet days: ${DAYS.filter((_, i) => week[i] === "on").join(", ") || "none"}`
    : "Buffet days not known";
  return (
    <span className={`bf-week bf-week-${size}`} role="img" aria-label={label}>
      {week.map((p, i) => (
        <span key={i} className={`bf-pan is-${p}${today === i ? " is-today" : ""}`} style={{ "--i": i } as React.CSSProperties} title={size === "l" ? undefined : `${DAYS[i]}: ${PAN_WORD[p]}`}>
          <b>{size === "l" ? DAYS[i].slice(0, 3) : DAYS[i][0]}</b>
          {size === "l" && <i>{p === "unknown" ? "?" : p === "closed" ? "Closed" : p === "off" ? "No" : "Buffet"}</i>}
        </span>
      ))}
    </span>
  );
}

// ── Small facts ───────────────────────────────────────────────────────────────

/** "Verified" and "Likely" are different claims, so they differ in shape and not only in colour. */
export function Claim({ level }: { level: RestaurantSummary["buffet_confidence"] }) {
  return level === "HIGH"
    ? <span className="bf-claim is-verified"><BadgeCheck size={15} aria-hidden="true" /> Verified</span>
    : <span className="bf-claim"><CircleHelp size={14} aria-hidden="true" /> Likely</span>;
}

export function Rating({ r, long = false }: { r: Pick<RestaurantSummary, "rating" | "review_count">; long?: boolean }) {
  if (!r.rating) return <span className="bf-rating is-none">No rating</span>;
  const n = r.review_count?.toLocaleString("en-US");
  return (
    <span className="bf-rating">
      <Star size={13} aria-hidden="true" fill="currentColor" strokeWidth={0} />
      <b>{r.rating.toFixed(1)}</b>
      {n && <span>{long ? `from ${n} Google reviews` : `(${n})`}</span>}
    </span>
  );
}

/** A restaurant photo, or an empty pan with its initial if there is none or it won't load. */
export function Photo({ name, photo, index = 0, width = 420, eager = false, alt = "", onMissing }: {
  name: string; photo?: string | null; index?: number; width?: number; eager?: boolean; alt?: string; onMissing?: () => void;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const fail = () => { setFailed(photo ?? null); onMissing?.(); };
  if (!photo || failed === photo) {
    return <span className="bf-photo is-empty" aria-hidden="true">{name.replace(/[^\p{L}\p{N}]/gu, "")[0]?.toUpperCase() ?? "B"}</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="bf-photo" src={photo.startsWith("/") ? photo : photoUrl(photo, "", width, index)} alt={alt}
      loading={eager ? "eager" : "lazy"} decoding="async" onError={fail}
      // An image can fail before React is listening.
      ref={el => { if (el?.complete && el.naturalWidth === 0 && el.currentSrc) fail(); }}
    />
  );
}
