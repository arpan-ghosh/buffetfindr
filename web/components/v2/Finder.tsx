"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ChevronDown, List, LocateFixed, Map as MapIcon, Menu, Search, SlidersHorizontal, X } from "lucide-react";
import { trackFilter, useTrackSearch } from "@/lib/analytics";
import { distanceMiles } from "@/lib/cluster";
import { recordEvent } from "@/lib/record-event";
import { REGION_DEFS, regionFor } from "@/lib/regions";
import { MAX_SPAN, pinSponsors } from "@/lib/sponsored";
import type { MapBounds, RestaurantSummary, RestaurantWithDetails } from "@/lib/types";
import { useSponsors } from "@/lib/use-sponsors";
import { Dialog } from "./Dialog";
import { FrontDoor, type Tray } from "./FrontDoor";
import { boundsOf, type LatLng } from "./geo";
import { MetroIndex, matchMetros } from "./MetroSearch";
import { PlaceView } from "./PlaceView";
import { Row } from "./Row";
import { SponsorNudge } from "./SponsorNudge";
import { SuggestForm } from "./SuggestForm";
import { Brand, Mark, SiteFooter, metroLabel, useMedia, useNow, type Metro } from "./ui";
import { go, useSearch } from "./url";
import { DAYS, DAY_SHORT, answer, momentIn, weekOf, type Group } from "./when";

const BuffetMap = dynamic(() => import("./BuffetMap").then(m => m.BuffetMap), {
  ssr: false, loading: () => <div className="bf-map is-loading" role="status">Loading the map…</div>,
});

// ── What the visitor is looking at ────────────────────────────────────────────

type Scope = { kind: "door" } | { kind: "all" } | { kind: "metro"; key: string } | { kind: "near" } | { kind: "area"; box: MapBounds } | { kind: "find"; q: string };

const PLACE = /^[A-Za-z0-9_-]{10,255}$/;
/** About 40 miles each way. */
const NEAR_DEG = 0.6;

function parse(search: string) {
  const p = new URLSearchParams(search);
  const region = p.get("region")?.toLowerCase() ?? "";
  const find = p.get("find")?.trim() ?? "";
  const place = p.get("place") ?? "";
  const day = DAY_SHORT.findIndex(d => d.toLowerCase() === p.get("day"));
  const scope: Scope = region === "all" ? { kind: "all" }
    : Object.hasOwn(REGION_DEFS, region) ? { kind: "metro", key: region }
    : p.has("near") ? { kind: "near" }
    : find.length >= 3 ? { kind: "find", q: find }
    : { kind: "door" };
  return { scope, place: PLACE.test(place) ? place : null, day: day < 0 ? null : day, map: p.get("view") === "map" };
}

const CLEAR = { region: null, near: null, find: null, place: null, view: null };

/** Snapped out to half a degree: a box centred on the visitor would tell our server where they are. */
const boxAround = (p: LatLng): MapBounds => {
  const lng = NEAR_DEG / Math.max(0.2, Math.cos((p.lat * Math.PI) / 180));
  const down = (v: number) => Math.floor(v * 2) / 2, up = (v: number) => Math.ceil(v * 2) / 2;
  return { south: down(p.lat - NEAR_DEG), north: up(p.lat + NEAR_DEG), west: down(p.lng - lng), east: up(p.lng + lng) };
};
const bboxParam = (b: MapBounds) => [b.west, b.south, b.east, b.north].map(v => v.toFixed(3)).join(",");

// ── Lists ─────────────────────────────────────────────────────────────────────

type Sort = "now" | "near" | "rating" | "reviews" | "score";
type Schedule = "" | "BOTH" | "WEEKEND_ONLY" | "WEEKDAY_ONLY";

const GROUPS: { key: Group; title: string; note: string }[] = [
  { key: "go", title: "Buffet day, open now", note: "" },
  { key: "soon", title: "Buffet day, opens later", note: "" },
  { key: "maybe", title: "Worth a call", note: "Open today, but we don’t know which days the buffet runs." },
  { key: "tomorrow", title: "Closed now, buffet tomorrow", note: "" },
  { key: "other", title: "Not today", note: "Closed for today, or no buffet today." },
];

const NOTHING = { verified: "" as "" | "HIGH" | "MEDIUM", open: false, schedule: "" as Schedule, been: false, ended: false };
type Filters = typeof NOTHING;

export function Finder({ metros, trays, total }: { metros: Metro[]; trays: Tray[]; total: string }) {
  const search = useSearch();
  const { scope: urlScope, place, day, map: mapView } = useMemo(() => parse(search ?? ""), [search]);
  const now = useNow();
  const wide = useMedia("(min-width: 900px)");

  const [area, setArea] = useState<{ box: MapBounds; from: string } | null>(null);
  const urlKey = urlScope.kind === "metro" ? urlScope.key : urlScope.kind === "find" ? `find:${urlScope.q}` : urlScope.kind;
  // An area drawn on the map lasts until the visitor chooses somewhere else.
  const scope: Scope = useMemo(
    () => (area && area.from === urlKey ? { kind: "area", box: area.box } : urlScope),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- urlKey stands for urlScope
    [area, urlKey],
  );

  const [here, setHere] = useState<LatLng | null>(null);
  const [geo, setGeo] = useState<"idle" | "asking" | "failed">("idle");
  const [rows, setRows] = useState<{ key: string; list: RestaurantSummary[]; failed: boolean } | null>(null);
  const [retry, setRetry] = useState(0);
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Filters>(NOTHING);
  const [sort, setSort] = useState<Sort>("now");
  const [been, setBeen] = useState<Set<string>>(() => new Set());
  const [hovered, setHovered] = useState<string | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  const [moved, setMoved] = useState<MapBounds | null>(null);
  const [dialog, setDialog] = useState<"" | "metros" | "filters" | "suggest" | "menu">("");
  const [searching, setSearching] = useState(false);
  const [detail, setDetail] = useState<RestaurantWithDetails | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // The front door is hidden before the first paint when the address asks for something else.
  useEffect(() => { document.querySelector("[data-v2-finder]")?.removeAttribute("data-v2-finder"); }, []);
  useEffect(() => {
    try {
      const ids = Object.keys(localStorage).filter(k => k.startsWith("visited_") && localStorage.getItem(k) === "true");
      setBeen(new Set(ids.map(k => k.slice(8))));
    } catch { /* storage is off */ }
  }, []);

  // ── Choosing somewhere ──
  const start = useCallback((patch: Record<string, string | null>, onDay: number | null = null) => {
    setArea(null); setQ(""); setMoved(null); setPeek(null); setSearching(false); setDialog("");
    go({ ...CLEAR, day: onDay === null ? null : DAY_SHORT[onDay].toLowerCase(), ...patch });
    window.scrollTo(0, 0);
  }, []);
  const toMetro = useCallback((key: string, onDay: number | null = null) => {
    try { localStorage.setItem("v2_metro", key); } catch { /* not remembered */ }
    trackFilter("region", key);
    start({ region: key }, onDay);
  }, [start]);

  const locate = useCallback((then: () => void) => {
    if (!navigator.geolocation) { setGeo("failed"); return; }
    setGeo("asking");
    navigator.geolocation.getCurrentPosition(
      p => { setHere({ lat: p.coords.latitude, lng: p.coords.longitude }); setGeo("idle"); then(); },
      () => setGeo("failed"),
      { timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  }, []);
  const toNear = useCallback((onDay: number | null = null) => {
    trackFilter("near_me", true); // never the coordinates
    locate(() => start({ near: "1" }, onDay));
  }, [locate, start]);
  // Opened from a link or reloaded: the position is never kept, so it has to be asked for again.
  const needsPlace = scope.kind === "near" && !here && geo === "idle";
  useEffect(() => { if (needsPlace) locate(() => {}); }, [needsPlace, locate]);

  // ── Loading ──
  const query =
    scope.kind === "metro" ? `state=${scope.key}`
    : scope.kind === "near" ? here && `state=all&bbox=${bboxParam(boxAround(here))}`
    : scope.kind === "area" ? `state=all&bbox=${bboxParam(scope.box)}`
    : scope.kind === "find" ? `state=all&search=${encodeURIComponent(scope.q)}`
    : null;
  useEffect(() => {
    if (!query) return;
    const c = new AbortController();
    fetch(`/api/restaurants?${query}&min_score=30&fields=lite`, { signal: c.signal })
      .then(res => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
      .then(d => setRows({ key: query, list: d.restaurants ?? [], failed: false }))
      .catch(e => { if (e?.name !== "AbortError") setRows({ key: query, list: [], failed: true }); });
    return () => c.abort();
  }, [query, retry]);
  const ready = rows !== null && rows.key === query;
  const all = useMemo(() => (ready ? rows.list : []), [ready, rows]);

  useEffect(() => { if (urlScope.kind === "metro") recordEvent({ event: "region_view", region: urlScope.key }); }, [urlKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── The open restaurant ──
  useEffect(() => {
    if (!place) { setDetail(null); return; }
    recordEvent({ event: "listing_view", place });
    let gone = false;
    fetch(`/api/restaurants?place_id=${encodeURIComponent(place)}`)
      .then(res => (res.ok ? res.json() : null))
      .then(d => {
        const full: RestaurantWithDetails | undefined = d?.restaurants?.[0];
        if (gone || full?.place_id !== place) return;
        setDetail(full);
        // A shared link names only the restaurant: put its metro behind it.
        if (parse(window.location.search).scope.kind === "door") go({ region: regionFor(full) ?? "all" }, true);
      })
      .catch(() => {}); // the list row stays up
    return () => { gone = true; };
  }, [place]);
  const opened: RestaurantWithDetails | null = place ? (detail?.place_id === place ? detail : all.find(r => r.place_id === place) ?? null) : null;
  // Closing a restaurant puts keyboard focus back on whatever opened it.
  const opener = useRef<HTMLElement | null>(null);
  const open = useCallback((id: string) => {
    if (!panelRef.current?.contains(document.activeElement)) opener.current = document.activeElement as HTMLElement | null;
    go({ place: id });
  }, []);
  useEffect(() => {
    if (place || !opener.current) return;
    if (opener.current.isConnected) opener.current.focus({ preventScroll: true });
    opener.current = null;
  }, [place]);
  const close = useCallback(() => go({ place: null }), []);
  useEffect(() => {
    if (!place) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) close(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [place, close]);
  // A phone shows the restaurant over the list, which shouldn't scroll underneath.
  useEffect(() => {
    if (!place || wide !== false) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [place, wide]);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (place) panelRef.current?.focus({ preventScroll: true }); }, [place]);

  // ── Filtering ──
  const distances = useMemo(() => {
    if (!here) return null;
    return new Map(all.map(r => [r.place_id, distanceMiles(here.lat, here.lng, r.lat, r.lng)]));
  }, [all, here]);

  const text = q.trim().toLowerCase();
  const beforeDay = useMemo(() => all.filter(r => {
    if (r.buffet_schedule === "DISCONTINUED" && !filters.ended) return false;
    if (filters.verified && r.buffet_confidence !== filters.verified) return false;
    if (filters.schedule && r.buffet_schedule !== filters.schedule) return false;
    if (filters.been && !been.has(r.place_id)) return false;
    if (filters.open && (now === null || answer(r, now).door.kind !== "open")) return false;
    return !text || r.name.toLowerCase().includes(text) || (r.address ?? "").toLowerCase().includes(text);
  }), [all, filters, been, now, text]);

  /** Buffets known to run on each day, which is how full each pan is. */
  const perDay = useMemo(() => {
    const n = [0, 0, 0, 0, 0, 0, 0];
    for (const r of beforeDay) weekOf(r).forEach((p, i) => { if (p === "on") n[i]++; });
    return n;
  }, [beforeDay]);
  const unknownDays = useMemo(() => beforeDay.filter(r => weekOf(r).includes("unknown")).length, [beforeDay]);

  const effectiveSort: Sort = sort === "near" && !here ? "now" : sort;
  const shown = useMemo(() => {
    const list = day === null ? [...beforeDay] : beforeDay.filter(r => weekOf(r)[day] === "on");
    const km = (r: RestaurantSummary) => distances?.get(r.place_id) ?? Infinity;
    if (effectiveSort === "rating") list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0));
    else if (effectiveSort === "reviews") list.sort((a, b) => (b.review_count ?? 0) - (a.review_count ?? 0));
    else if (effectiveSort === "near" || (effectiveSort === "now" && scope.kind === "near")) list.sort((a, b) => km(a) - km(b));
    return list;
  }, [beforeDay, day, effectiveSort, distances, scope.kind]);

  // Never while searching, and across metros only when looking at about the size of one.
  const sponsors = useSponsors();
  const span = scope.kind === "area" ? scope.box.north - scope.box.south : scope.kind === "near" ? NEAR_DEG * 2 + 1 : 0;
  const spots = text || scope.kind === "find" || scope.kind === "door" || scope.kind === "all" || span > MAX_SPAN ? [] : sponsors;
  const { rows: ordered, pinned } = useMemo(
    () => pinSponsors(shown, spots, scope.kind === "metro" ? scope.key : null),
    [shown, spots, scope], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const sections = useMemo(() => {
    const top = ordered.filter(r => pinned.has(r.place_id));
    const rest = ordered.filter(r => !pinned.has(r.place_id));
    const out: { key: string; title: string; note: string; list: RestaurantSummary[] }[] = [];
    if (top.length) out.push({ key: "sponsored", title: "", note: "", list: top });
    if (effectiveSort === "now" && day === null && now !== null) {
      const by = new Map<Group, RestaurantSummary[]>();
      for (const r of rest) { const g = answer(r, now).group; by.set(g, [...(by.get(g) ?? []), r]); }
      for (const g of GROUPS) { const list = by.get(g.key); if (list) out.push({ key: g.key, title: g.title, note: g.note, list }); }
    } else if (rest.length) out.push({ key: "all", title: "", note: "", list: rest });
    return out;
  }, [ordered, pinned, effectiveSort, day, now]);
  /** The order on screen, which the phone's map cards follow too. */
  const flat = useMemo(() => sections.flatMap(s => s.list), [sections]);

  const plain = !filters.verified && !filters.open && !filters.schedule && !filters.been && day === null;
  useTrackSearch(q, ready ? shown.length : null, `map:${scope.kind === "metro" ? scope.key : "all"}`, plain);

  // ── The map ──
  const today = useMemo(() => {
    if (now === null) return null;
    return momentIn(all[0]?.state, now).day;
  }, [all, now]);
  const panOf = useCallback((r: RestaurantSummary) => weekOf(r)[day ?? today ?? 0], [day, today]);
  const fit = useMemo(() => {
    if (scope.kind === "all") return { south: 25, north: 54, west: -124, east: -70 }; // North America: fitting every country makes one heap of pins
    if (scope.kind === "area") return scope.box;
    if (scope.kind === "near" && here) {
      const near = all.filter(r => (distances?.get(r.place_id) ?? 99) < 15);
      return boundsOf([here, ...(near.length ? near : all)]);
    }
    return boundsOf(all);
  }, [scope, all, here, distances]);
  const onMoved = useCallback((b: MapBounds) => setMoved(b), []);
  const fitKey = `${query ?? scope.kind}|${ready}`;
  useEffect(() => { setMoved(null); setPeek(null); }, [query]);

  // ── Render ──
  if (scope.kind === "door") {
    return (
      <>
        <header className="bf-top">
          <Brand />
          <nav aria-label="Main" className="bf-nav">
            <button type="button" onClick={() => start({ region: "all" })}>Map of metros</button>
            <Link href="/v2/for-restaurants">For restaurants</Link>
            <button type="button" onClick={() => setDialog("suggest")}>Suggest a buffet</button>
            <a href="/" className="bf-nav-back">Current site</a>
          </nav>
          <button type="button" className="bf-icon bf-phone-only" aria-label="Menu" onClick={() => setDialog("menu")}><Menu size={22} aria-hidden="true" /></button>
        </header>
        <FrontDoor
          metros={metros} trays={trays} total={total} locating={geo === "asking"}
          notice={geo === "failed" ? "We couldn’t get your location. Allow it in your browser, or pick a city." : null}
          onMetro={toMetro} onNear={toNear} onName={name => start({ find: name })}
        />
        <SponsorNudge hidden={!!dialog} />
        <SuggestForm open={dialog === "suggest"} onClose={() => setDialog("")} />
        <MenuDialog open={dialog === "menu"} onClose={() => setDialog("")} onSuggest={() => setDialog("suggest")} onMap={() => start({ region: "all" })} />
      </>
    );
  }

  const title = scope.kind === "metro" ? metroLabel(scope.key) : scope.kind === "near" ? "Near you" : scope.kind === "area" ? "This part of the map" : scope.kind === "find" ? `“${scope.q}”` : "All metros";
  const go1 = sections.find(s => s.key === "go")?.list.length ?? 0;
  const soon = sections.find(s => s.key === "soon")?.list.length ?? 0;
  const tomorrow = today === null ? null : (today + 1) % 7;
  const activeFilters = [filters.verified, filters.schedule, filters.been, filters.ended].filter(Boolean).length;
  const setDay = (d: number | null) => { trackFilter("day", d === null ? "" : DAY_SHORT[d]); go({ day: d === null ? null : DAY_SHORT[d].toLowerCase() }, true); listRef.current?.scrollTo(0, 0); };
  const patch = (p: Partial<Filters>) => {
    setFilters(f => ({ ...f, ...p }));
    for (const [k, v] of Object.entries(p)) trackFilter(k === "verified" ? "confidence" : k === "open" ? "open_now" : k === "been" ? "visited" : k, v);
  };
  const reset = () => { setFilters(NOTHING); setQ(""); setDay(null); };
  const showMap = wide === true || (wide === false && mapView);
  const showList = wide !== false || !mapView;
  const most = Math.max(1, ...perDay);

  /** Nothing here has known days: say so once, instead of showing a week of zeros. */
  const noneKnown = ready && day === null && unknownDays > 0 && !perDay.some(Boolean);
  const openNow = noneKnown && now !== null ? shown.filter(r => answer(r, now).door.kind === "open").length : 0;

  // The answer is the headline.
  const buffets = (n: number) => `${n} ${n === 1 ? "buffet" : "buffets"}`;
  const summary =
    scope.kind === "all" ? `${metros.length} metros, ${total} buffets`
    : !ready ? (rows?.failed ? "Something went wrong" : scope.kind === "near" && geo === "asking" ? "Finding you…" : "Looking…")
    : text ? `${buffets(shown.length)} matching “${q.trim()}”`
    : scope.kind === "find" ? `${buffets(shown.length)} matching “${scope.q}”`
    : day !== null ? `${buffets(shown.length)} known to run on ${DAYS[day]}`
    : !shown.length ? "Nothing to show"
    : effectiveSort !== "now" ? buffets(shown.length)
    : noneKnown ? `${openNow || "None"} open now, buffet days unknown`
    : go1 ? `${go1} open now on a buffet day`
    : soon ? `${soon} opening later on a buffet day`
    : "None open now with a known buffet today";

  const list = (
    <>
      <div className="bf-list-head">
        <h1 aria-live="polite"><span className="bf-sr">{title}: </span>{summary}</h1>
      </div>

      {scope.kind === "all" ? (
        <MetroIndex metros={metros} onMetro={k => toMetro(k)} />
      ) : (
        <>
          {!noneKnown && <div className="bf-days" role="group" aria-label="Buffet on which day?">
            {DAYS.map((d, i) => (
              <button key={d} type="button" aria-pressed={day === i} className={`${today === i ? "is-today" : ""}${perDay[i] ? "" : " is-none"}`} onClick={() => setDay(day === i ? null : i)}
                aria-label={`${d}${today === i ? ", today" : ""}: ${perDay[i]} known buffets`} style={{ "--fill": perDay[i] / most } as React.CSSProperties}>
                <b>{DAY_SHORT[i]}</b><em>{ready ? perDay[i] : ""}</em>
              </button>
            ))}
          </div>}
          {ready && unknownDays > 0 && !noneKnown && (
            <p className="bf-days-note">{day === null
              ? `Known buffets each day. ${unknownDays} more have unknown days.`
              : <>{unknownDays} more have unknown days. <button type="button" onClick={() => setDay(null)}>Show every day</button></>}</p>
          )}

          <div className="bf-tools">
            <button type="button" className="bf-chip" aria-pressed={filters.open} onClick={() => patch({ open: !filters.open })}>Open now</button>
            <button type="button" className="bf-chip" aria-pressed={filters.verified === "HIGH"} onClick={() => patch({ verified: filters.verified === "HIGH" ? "" : "HIGH" })}>Verified</button>
            <button type="button" className="bf-chip" aria-haspopup="dialog" onClick={() => setDialog("filters")}><SlidersHorizontal size={17} aria-hidden="true" /> <span className="bf-chip-word">Filters</span>{activeFilters > 0 && <em>{activeFilters}</em>}</button>
            <label className="bf-sort"><span className="bf-sr">Sort by</span>
              <select value={effectiveSort} onChange={e => {
                const v = e.target.value as Sort;
                if (v === "near" && !here) { locate(() => setSort("near")); return; }
                setSort(v); trackFilter("sort", v === "now" ? "" : v);
              }}>
                <option value="now">{day === null ? "On now" : "Default"}</option>
                <option value="near">Nearest</option>
                <option value="rating">Top rated</option>
                <option value="reviews">Most reviewed</option>
                <option value="score">Best evidence</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
          </div>

          {geo === "failed" && <p role="alert" className="bf-error">We couldn’t get your location. Allow it in your browser, or <button type="button" onClick={() => setDialog("metros")}>pick a city</button>.</p>}

          {ready && rows.failed && (
            <div className="bf-empty"><h2>The list didn’t load</h2><p>Check your connection and try again.</p><button type="button" className="bf-btn" onClick={() => { setRows(null); setRetry(n => n + 1); }}>Try again</button></div>
          )}
          {!ready && query && <ul className="bf-skeleton" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <li key={i} />)}</ul>}

          {ready && !rows.failed && effectiveSort === "now" && day === null && !text && go1 + soon === 0 && tomorrow !== null && perDay[tomorrow] > 0 && (
            <button type="button" className="bf-tomorrow" onClick={() => setDay(tomorrow)}>See the {perDay[tomorrow]} with a buffet tomorrow</button>
          )}

          {ready && sections.map(s => (
            <section key={s.key} className={`bf-group is-${s.key}`}>
              {s.title && <header><h2>{s.title} <em>{s.list.length}</em></h2>{s.note && <p>{s.note}</p>}</header>}
              <ul>
                {s.list.map(r => (
                  <li key={r.place_id}>
                    <Row r={r} now={now} day={day} distance={distances?.get(r.place_id) ?? null} selected={place === r.place_id} sponsored={pinned.has(r.place_id)}
                      been={been.has(r.place_id)} onOpen={open} onHover={wide ? setHovered : undefined} />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {ready && !rows.failed && flat.length === 0 && (
            <div className="bf-empty">
              <h2>{all.length === 0 ? (scope.kind === "find" ? "No restaurant matches that" : "No buffets listed here yet") : "Nothing matches"}</h2>
              {all.length > 0 && <p>{text ? `No buffet in this list matches “${q.trim()}”${plain ? "" : " with these filters"}.` : "Try fewer filters."}</p>}
              {scope.kind === "near" && all.length === 0 && here && <Closest metros={metros} here={here} onMetro={toMetro} />}
              <div>
                {all.length > 0 && <button type="button" className="bf-btn" onClick={reset}>Clear search and filters</button>}
                {text.length >= 3 && scope.kind !== "find" && <button type="button" className="bf-btn" onClick={() => start({ find: q.trim() })}>Search all {metros.length} metros</button>}
                {all.length === 0 && <button type="button" className="bf-btn" onClick={() => setDialog("metros")}>Pick a metro</button>}
                <button type="button" className="bf-btn" onClick={() => setDialog("suggest")}>Suggest a buffet</button>
              </div>
            </div>
          )}
          {scope.kind === "metro" && ready && all.length > 0 && <p className="bf-week-link"><Link href={`/v2/buffets/${scope.key}`}>See the whole week in {title} at a glance</Link></p>}
        </>
      )}
      <SiteFooter classic={scope.kind === "metro" ? `/?region=${scope.key}` : "/"} />
    </>
  );

  return (
    <div className={`bf-finder${place ? " has-place" : ""}${!showList ? " is-map" : ""}`}>
      <header className={`bf-top is-finder${searching ? " is-searching" : ""}`}>
        <button type="button" className="bf-brand" onClick={() => start({})} aria-label="BuffetFindr, start again"><Mark /> <span>BuffetFindr</span></button>
        <button type="button" className="bf-where" aria-haspopup="dialog" onClick={() => setDialog("metros")}>
          <span>{title}</span><ChevronDown size={18} aria-hidden="true" />
        </button>
        {scope.kind !== "all" && (
          <label className="bf-filter">
            <Search size={18} aria-hidden="true" /><span className="bf-sr">Search this list</span>
            <input type="search" value={q} placeholder="Name or suburb" onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
            {q && <button type="button" onClick={() => setQ("")} aria-label="Clear search"><X size={18} aria-hidden="true" /></button>}
          </label>
        )}
        <nav aria-label="Main" className="bf-nav">
          <Link href="/v2/for-restaurants">For restaurants</Link>
          <button type="button" onClick={() => setDialog("suggest")}>Suggest a buffet</button>
          <a href={scope.kind === "metro" ? `/?region=${scope.key}` : "/"} className="bf-nav-back">Current site</a>
        </nav>
        {scope.kind !== "all" && (
          <button type="button" className="bf-icon bf-phone-only" aria-label={searching ? "Close search" : "Search this list"} aria-expanded={searching}
            onClick={() => { if (searching) setQ(""); setSearching(s => !s); }}>{searching ? <X size={22} aria-hidden="true" /> : <Search size={22} aria-hidden="true" />}</button>
        )}
        <button type="button" className="bf-icon bf-phone-only" aria-label="Menu" onClick={() => setDialog("menu")}><Menu size={22} aria-hidden="true" /></button>
      </header>

      <div className="bf-panes">
        {showList && <main ref={listRef} className="bf-list" tabIndex={-1} inert={wide === false && !!place}>{list}</main>}
        {showMap && (
          <div className="bf-map-pane" inert={wide === false && !!place}>
            <BuffetMap
              rows={flat} panOf={panOf} metros={scope.kind === "all" ? metros : null} selected={wide ? place : peek} hovered={hovered} here={here}
              fit={ready || scope.kind === "all" ? fit : null} fitKey={fitKey} onSelect={wide ? open : setPeek} onMetro={toMetro} onMoved={onMoved}
            />
            {moved && scope.kind !== "all" && (
              <button type="button" className="bf-btn bf-here-btn" onClick={() => { setQ(""); setArea({ box: moved, from: urlKey }); setMoved(null); }}><Search size={16} aria-hidden="true" /> Search this area</button>
            )}
            {scope.kind !== "all" && <p className="bf-legend"><span className="is-on">Buffet {day === null ? "today" : DAY_SHORT[day]}</span><span className="is-unknown">Unknown</span><span className="is-off">No buffet</span></p>}
            {wide === false && scope.kind !== "all" && <Cards rows={flat} peek={peek} onPeek={setPeek} now={now} day={day} distances={distances} pinned={pinned} been={been} onOpen={open} />}
          </div>
        )}
        {place && (
          <div className="bf-detail" ref={panelRef} tabIndex={-1} role="region" aria-label={opened?.name ?? "Restaurant"} key={place}>
            <button type="button" className="bf-detail-back" onClick={close}>{wide ? <><X size={20} aria-hidden="true" /> Close</> : <><ArrowLeft size={20} aria-hidden="true" /> {title}</>}</button>
            {opened
              ? <PlaceView r={opened} now={now} variant="panel" onBeenHere={(id, v) => setBeen(s => { const n = new Set(s); if (v) n.add(id); else n.delete(id); return n; })} />
              : <p className="bf-quiet" role="status">Loading…</p>}
          </div>
        )}
      </div>

      {!place && (
        <button type="button" className="bf-switch bf-phone-only" onClick={() => go({ view: mapView ? null : "map" })}>
          {mapView ? <><List size={20} aria-hidden="true" /> List</> : <><MapIcon size={20} aria-hidden="true" /> Map</>}
        </button>
      )}
      <SponsorNudge hidden={!!dialog || !!place || searching || (wide === false && mapView)} />

      <Dialog open={dialog === "metros"} onClose={() => setDialog("")} title="Where to?" className="is-tall">
        <MetroPick metros={metros} current={scope.kind === "metro" ? scope.key : undefined} locating={geo === "asking"} onNear={() => toNear(day)} onMetro={k => toMetro(k, day)} onAll={() => start({ region: "all" })} />
      </Dialog>
      <Dialog open={dialog === "filters"} onClose={() => setDialog("")} title="Filters">
        <div className="bf-filters">
          <Choice label="When the buffet runs" value={filters.schedule} onChange={v => patch({ schedule: v })} options={[["", "Any"], ["BOTH", "Daily"], ["WEEKEND_ONLY", "Weekends only"], ["WEEKDAY_ONLY", "Weekdays only"]]} />
          <Choice label="How sure we are" value={filters.verified} onChange={v => patch({ verified: v })} options={[["", "Any"], ["HIGH", "Verified"], ["MEDIUM", "Likely"]]} />
          <label className="bf-check"><input type="checkbox" checked={filters.open} onChange={e => patch({ open: e.target.checked })} /> Open now</label>
          <label className="bf-check"><input type="checkbox" checked={filters.been} onChange={e => patch({ been: e.target.checked })} /> Only places I’ve been</label>
          <label className="bf-check"><input type="checkbox" checked={filters.ended} onChange={e => patch({ ended: e.target.checked })} /> Include buffets that have reportedly ended</label>
          <div className="bf-filters-end">
            <button type="button" className="bf-btn" onClick={() => setFilters(NOTHING)}>Clear</button>
            <button type="button" className="bf-btn is-main" onClick={() => setDialog("")}>Show {shown.length}</button>
          </div>
        </div>
      </Dialog>
      <SuggestForm open={dialog === "suggest"} onClose={() => setDialog("")} region={scope.kind === "metro" ? scope.key : undefined} />
      <MenuDialog open={dialog === "menu"} onClose={() => setDialog("")} onSuggest={() => setDialog("suggest")} onMap={() => start({ region: "all" })} classic={scope.kind === "metro" ? `/?region=${scope.key}` : "/"} />
    </div>
  );
}

// ── Parts ─────────────────────────────────────────────────────────────────────

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset className="bf-choice">
      <legend>{label}</legend>
      <div>{options.map(([v, name]) => <label key={v}><input type="radio" name={label} checked={value === v} onChange={() => onChange(v)} /><span>{name}</span></label>)}</div>
    </fieldset>
  );
}

function MetroPick({ metros, current, locating, onNear, onMetro, onAll }: { metros: Metro[]; current?: string; locating: boolean; onNear: () => void; onMetro: (k: string) => void; onAll: () => void }) {
  const [q, setQ] = useState("");
  const hits = useMemo(() => matchMetros(metros, q), [metros, q]);
  useTrackSearch(q, hits.length, "region_picker");
  return (
    <div className="bf-pick">
      <label className="bf-filter is-block"><Search size={18} aria-hidden="true" /><span className="bf-sr">Find a city</span>
        <input type="search" autoFocus value={q} placeholder="City, suburb or state" onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && q.trim() && hits[0]) onMetro(hits[0].key); }} /></label>
      <div className="bf-pick-quick">
        <button type="button" className="bf-btn is-main" onClick={onNear} disabled={locating}><LocateFixed size={18} aria-hidden="true" /> {locating ? "Finding you…" : "Near me"}</button>
        <button type="button" className="bf-btn" onClick={onAll}>Map of metros</button>
      </div>
      {hits.length ? <MetroIndex metros={hits} onMetro={onMetro} current={current} /> : <p className="bf-quiet">We don’t cover “{q.trim()}” yet.</p>}
    </div>
  );
}

function Closest({ metros, here, onMetro }: { metros: Metro[]; here: LatLng; onMetro: (k: string) => void }) {
  const [best, miles] = metros.map(m => [m, distanceMiles(here.lat, here.lng, m.lat, m.lng)] as const).sort((a, b) => a[1] - b[1])[0];
  return <p>The closest metro we cover is <button type="button" onClick={() => onMetro(best.key)}>{best.label}</button>, about {Math.round(miles)} miles away.</p>;
}

function MenuDialog({ open, onClose, onSuggest, onMap, classic = "/" }: { open: boolean; onClose: () => void; onSuggest: () => void; onMap: () => void; classic?: string }) {
  return (
    <Dialog open={open} onClose={onClose} title="Menu">
      <nav className="bf-menu" aria-label="Menu">
        <button type="button" onClick={onMap}>Map of metros</button>
        <button type="button" onClick={onSuggest}>Suggest a buffet</button>
        <Link href="/v2/for-restaurants">For restaurants</Link>
        <Link href="/privacy">Privacy</Link>
        <a href={classic}>Back to the current site</a>
      </nav>
    </Dialog>
  );
}

const MAX_CARDS = 60;

/** On a phone's map: swipe the cards and the pins follow, tap a pin and the cards follow. */
function Cards({ rows, peek, onPeek, now, day, distances, pinned, been, onOpen }: {
  rows: RestaurantSummary[]; peek: string | null; onPeek: (id: string) => void; now: number | null; day: number | null;
  distances: Map<string, number> | null; pinned: Set<string>; been: Set<string>; onOpen: (id: string) => void;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cards = useMemo(() => {
    const first = rows.slice(0, MAX_CARDS);
    const extra = peek && !first.some(r => r.place_id === peek) ? rows.find(r => r.place_id === peek) : undefined;
    return extra ? [extra, ...first] : first;
  }, [rows, peek]);

  useEffect(() => {
    const el = ref.current;
    const i = cards.findIndex(r => r.place_id === peek);
    const card = el?.children[i] as HTMLElement | undefined;
    if (!el || !card) return;
    const left = card.offsetLeft - (el.clientWidth - card.clientWidth) / 2;
    if (Math.abs(el.scrollLeft - left) > 12) el.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [peek, cards]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const settle = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const mid = el.scrollLeft + el.clientWidth / 2;
      const i = [...el.children].findIndex(c => (c as HTMLElement).offsetLeft + (c as HTMLElement).clientWidth > mid);
      if (cards[i] && (peek || i > 0)) onPeek(cards[i].place_id);
    }, 140);
  };

  return (
    <ul className="bf-cards" ref={ref} onScroll={settle}>
      {cards.map(r => (
        <li key={r.place_id}><Row compact r={r} now={now} day={day} distance={distances?.get(r.place_id) ?? null} selected={peek === r.place_id} sponsored={pinned.has(r.place_id)} been={been.has(r.place_id)} onOpen={onOpen} /></li>
      ))}
    </ul>
  );
}
