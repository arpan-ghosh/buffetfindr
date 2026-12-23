"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Globe, Navigation, Phone, Share2, Star } from "lucide-react";
import { TrackedOutboundLink } from "@/components/TrackedOutboundLink";
import { formatDays } from "@/lib/buffet-days";
import type { RestaurantWithDetails } from "@/lib/types";
import { shortLocation } from "@/lib/utils";
import { Claim, Photo, Rating, Week } from "./ui";
import { Votes } from "./Votes";
import { DAYS, answer, hoursOn, patternLabel, weekOf, type Answer } from "./when";

// ── Words ─────────────────────────────────────────────────────────────────────

/** The scraper's notes, said the way a person would. Anything new is shown as written. */
export function plainEvidence(raw: string): string {
  const reviews = raw.match(/^buffet mentioned in (\d+)\/(\d+) reviews$/);
  if (reviews) return `${reviews[1]} of the ${reviews[2]} Google reviews we read mention a buffet`;
  if (/^buffet mentioned in 1 review$/.test(raw)) return "One Google review we read mentions a buffet";
  if (/^matched 'Indian buffet' search query$/.test(raw)) return "It comes up in a Google search for “Indian buffet”";
  if (/^buffet in Google summary$/.test(raw)) return "Google’s summary of the restaurant mentions a buffet";
  if (/^'buffet' in restaurant name$/.test(raw)) return "“Buffet” is in its name";
  if (/^manually verified/.test(raw)) return "Checked by hand";
  const site = raw.match(/^buffet on website: (.+)$/);
  if (site) return `Its website says ${site[1].split(", ").map(w => `“${w}”`).join(", ")}`;
  return raw[0].toUpperCase() + raw.slice(1);
}

function daysSource(r: RestaurantWithDetails, a: Answer | null): string {
  const label = patternLabel(r);
  if (r.owner_confirmed_at) return "";
  if (r.buffet_schedule === "DISCONTINUED") return "";
  if (!label) return "We haven’t found which days the buffet runs, so call before you go.";
  const sunday = r.buffet_schedule === "WEEKEND_ONLY" ? " Some weekend buffets run on Sunday only." : "";
  return `${label}, going by recent reviews.${sunday} ${a ? "The buffet can finish before the restaurant closes, so call ahead." : ""}`;
}

/** The restaurant's own word, shown only when it has given it. */
function Confirmed({ r }: { r: RestaurantWithDetails }) {
  if (!r.owner_confirmed_at) return null;
  const facts = r.buffet_schedule === "DISCONTINUED"
    ? "No longer offered"
    : [r.buffet_days?.length ? formatDays(r.buffet_days) : null, r.buffet_hours].filter(Boolean).join(", ");
  if (!facts) return null;
  const date = new Date(r.owner_confirmed_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  return <p className="bf-confirmed"><Check size={18} aria-hidden="true" /><span><b>Buffet: {facts}</b><small>Confirmed by the restaurant, {date}</small></span></p>;
}

// ── Reviews ───────────────────────────────────────────────────────────────────

interface Review { author: string; rating: number; text: string; timeAgo: string; publishedAt?: string }

/** Google's "2 weeks ago" is fixed when fetched and kept 30 days, so count from the date instead. */
function since(iso?: string): string | null {
  const days = iso ? Math.floor((Date.now() - Date.parse(iso)) / 86_400_000) : NaN;
  if (!(days >= 0)) return null;
  const [n, unit] = days < 7 ? [days, "day" as const] : days < 30 ? [Math.floor(days / 7), "week" as const]
    : days < 365 ? [Math.floor(days / 30), "month" as const] : [Math.floor(days / 365), "year" as const];
  return n ? new Intl.RelativeTimeFormat("en").format(-n, unit) : "today";
}

/** Loaded only once they're nearly on screen: a first request for a restaurant is a paid one. */
function Reviews({ placeId }: { placeId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  useEffect(() => {
    setReviews([]);
    let gone = false;
    const o = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      o.disconnect();
      fetch(`/api/reviews?place_id=${placeId}`)
        .then(res => (res.ok ? res.json() : null))
        .then(d => { if (!gone && Array.isArray(d?.reviews)) setReviews(d.reviews.filter((x: Review) => x.text)); })
        .catch(() => {});
    }, { rootMargin: "200px" });
    if (ref.current) o.observe(ref.current);
    return () => { gone = true; o.disconnect(); };
  }, [placeId]);

  return (
    <div ref={ref}>
      {reviews.length > 0 && (
        <section className="bf-block">
          <h2>What people say on Google</h2>
          <ul className="bf-reviews">
            {reviews.map((v, i) => (
              <li key={i}>
                <p>{v.text}</p>
                <small><Star size={12} fill="currentColor" strokeWidth={0} aria-hidden="true" /> {v.rating} out of 5, {v.author}, {since(v.publishedAt) ?? v.timeAgo}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** One size for both, so choosing a thumbnail doesn't download it again. Saved copies are this wide. */
const PHOTO_WIDTH = 600;

// ── The view ──────────────────────────────────────────────────────────────────

/**
 * One restaurant. `panel` sits beside the map, or fills a phone; `page` is /v2/restaurant/[id].
 * It can start from a list row (no phone, website or evidence yet) and fill in.
 */
/** Give it `key={place_id}`: its state belongs to one restaurant. */
export function PlaceView({ r, now, variant, onBeenHere, children }: {
  r: RestaurantWithDetails; now: number | null; variant: "panel" | "page"; onBeenHere?: (id: string, been: boolean) => void; children?: React.ReactNode;
}) {
  const [been, setBeen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [learned, setLearned] = useState<{ id: string; schedule: RestaurantWithDetails["buffet_schedule"] } | null>(null);
  const [shot, setShot] = useState(0);
  const [missing, setMissing] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    try { setBeen(localStorage.getItem(`visited_${r.place_id}`) === "true"); } catch { setBeen(false); }
  }, [r.place_id]);

  // As on the current site's panel: a listing whose schedule was never worked out asks for it once.
  const asked = useRef("");
  useEffect(() => {
    if (variant !== "panel" || r.buffet_schedule != null || !r.scraped_at || asked.current === r.place_id) return;
    asked.current = r.place_id;
    fetch("/api/analyze-schedule", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ place_id: r.place_id }) })
      .then(res => (res.ok ? res.json() : null))
      .then(d => { if (d?.buffet_schedule) setLearned({ id: r.place_id, schedule: d.buffet_schedule }); })
      .catch(() => {});
  }, [r.place_id, r.buffet_schedule, r.scraped_at, variant]);

  const place: RestaurantWithDetails = learned?.id === r.place_id ? { ...r, buffet_schedule: learned.schedule } : r;
  const a = now === null ? null : answer(place, now);
  const week = a?.week ?? weekOf(place);
  const photos = place.photo_refs ?? [];
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${place.name}, ${place.address ?? ""}`)}&destination_place_id=${place.place_id}`;
  const googlePage = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name)}&query_place_id=${place.place_id}`;
  const link = { restaurantId: place.place_id, address: place.address, state: place.state };

  const share = async () => {
    const url = `https://www.buffetfindr.com/restaurant/${place.place_id}`; // the lasting address, not the beta's
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: place.name, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* not allowed here */ }
  };
  const toggleBeen = () => {
    const next = !been;
    setBeen(next);
    try { localStorage.setItem(`visited_${place.place_id}`, String(next)); } catch { /* this visit only */ }
    onBeenHere?.(place.place_id, next);
  };

  const Title = variant === "page" ? "h1" : "h2";
  const actions = (
    <div className="bf-actions">
      <TrackedOutboundLink action="directions" {...link} href={directions} target="_blank" rel="noopener noreferrer" className="bf-btn is-main"><Navigation size={18} aria-hidden="true" /> Directions</TrackedOutboundLink>
      {place.phone && <TrackedOutboundLink action="phone" {...link} href={`tel:${place.phone.replace(/[^\d+]/g, "")}`} className="bf-btn"><Phone size={18} aria-hidden="true" /> Call</TrackedOutboundLink>}
      {place.website && <TrackedOutboundLink action="website" {...link} href={place.website} target="_blank" rel="noopener noreferrer" className="bf-btn"><Globe size={18} aria-hidden="true" /> Website</TrackedOutboundLink>}
    </div>
  );

  return (
    <article className={`bf-place is-${variant}`}>
      <div className={`bf-shots${photos.length ? "" : " is-bare"}${photos.length > 1 && missing.size < Math.min(photos.length, 5) - 1 ? " has-row" : ""}`}>
        <div className="bf-shot-main"><Photo name={place.name} photo={photos[shot] ?? photos[0]} index={shot} width={PHOTO_WIDTH} eager alt={`${place.name}, photo ${shot + 1}`} /></div>
        {/* Thumbnails under the photo; on a phone, the photos themselves, to swipe through. */}
        {photos.length > 1 && missing.size < Math.min(photos.length, 5) - 1 && (
          <div className="bf-shot-row" role="group" aria-label="Photos">
            {photos.slice(0, 5).map((p, i) => !missing.has(i) && (
              <button key={p} type="button" aria-pressed={i === shot} aria-label={`Photo ${i + 1}`} onClick={() => setShot(i)}>
                <Photo name={place.name} photo={p} index={i} width={PHOTO_WIDTH} onMissing={() => setMissing(m => new Set(m).add(i))} />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="bf-place-main">
        <header className="bf-place-head">
          <Title className={place.name.length > 48 ? "is-long" : undefined}>{place.name}</Title>
          <p><span>{shortLocation(place.address ?? "", place.state)}</span><Rating r={place} long /><Claim level={place.buffet_confidence} /></p>
        </header>

        <section className={`bf-answer${a ? ` is-${a.group}` : ""}`} aria-label="Is the buffet on?">
          <p className="bf-answer-head" suppressHydrationWarning>{a?.headline ?? (patternLabel(place) ? `Buffet: ${patternLabel(place)}` : "Buffet days unknown.")}</p>
          <p className="bf-answer-next">{a?.detail ?? " "}</p>
          <Week week={week} today={a?.today} size="l" />
          {daysSource(place, a) && <p className="bf-answer-note">{daysSource(place, a)}</p>}
          <Confirmed r={place} />
        </section>

        {actions}

        <section className="bf-block">
          <h2>Opening hours</h2>
          {place.hours?.length ? (
            <table className="bf-hours">
              <tbody>
                {DAYS.map((d, i) => (
                  <tr key={d} className={a?.today === i ? "is-today" : undefined}>
                    <th scope="row">{d}{a?.today === i && <span className="bf-sr"> (today)</span>}</th>
                    <td>{(hoursOn(place.hours, i) ?? "Not listed").split(", ").map(s => <span key={s}>{s}</span>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <p>Google doesn’t list opening hours for this restaurant.</p>}
          <p className="bf-fine">These are the restaurant’s hours. We show buffet hours only when a restaurant confirms them.</p>
        </section>

        <section className="bf-block">
          <h2>{place.buffet_confidence === "HIGH" ? "Why it’s verified" : "Why it’s only likely"}</h2>
          <p>{place.buffet_confidence === "HIGH"
            ? "We found strong evidence of a buffet here. It isn’t a guarantee, because buffets come and go."
            : "We found some evidence of a buffet here, but not enough to be sure. Call first."}</p>
          {!!place.buffet_evidence?.length && <ul className="bf-evidence">{place.buffet_evidence.map(e => <li key={e}>{plainEvidence(e)}</li>)}</ul>}
          <Votes placeId={place.place_id} />
        </section>

        <section className="bf-block">
          <h2>Getting there</h2>
          <p>{place.address}</p>
          <div className="bf-links">
            <a href={googlePage} target="_blank" rel="noopener noreferrer">Google Maps page <ArrowUpRight size={16} aria-hidden="true" /></a>
            <button type="button" onClick={share}><Share2 size={16} aria-hidden="true" /> <span role="status">{copied ? "Link copied" : "Share"}</span></button>
            <button type="button" aria-pressed={been} onClick={toggleBeen}><Check size={16} aria-hidden="true" /> {been ? "You’ve been here" : "Mark as been here"}</button>
          </div>
        </section>

        <Reviews placeId={place.place_id} />
        {children}

        <p className="bf-fine bf-place-end">
          {variant === "panel" && <><Link href={`/v2/restaurant/${place.place_id}`}>Open full page</Link> </>}
          <Link href="/v2/for-restaurants">Is this your restaurant? Correct it</Link>
        </p>
      </div>
    </article>
  );
}
