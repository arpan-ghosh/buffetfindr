"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { Map, List, Loader2, Menu, X, ChevronLeft, ChevronRight, Globe2, MessageCircle } from "lucide-react";
import { RestaurantCard } from "@/components/RestaurantCard";
import { FilterBar, type SortOption } from "@/components/FilterBar";
import { RestaurantDetail } from "@/components/RestaurantDetail";
import { SponsorBubble } from "@/components/SponsorBubble";
import { NewSiteLink } from "@/components/NewSiteLink";
import { SubmitRestaurantModal } from "@/components/SubmitRestaurantModal";
import { CHAT_ENABLED, RestaurantChat } from "@/components/RestaurantChat";
import { SUPPORT_EMAIL } from "@/lib/contact";
import type { MapFocusTarget, UserLocation } from "@/components/RestaurantMap";
import { distanceMiles } from "@/lib/cluster";
import { isOpenNow } from "@/lib/utils";
import { REGION_DEFS, REGION_KEYS } from "@/lib/regions";
import { REGION_META } from "@/lib/region-meta";
import { trackFilter, useTrackSearch } from "@/lib/analytics";
import { recordEvent } from "@/lib/record-event";
import { MAX_SPAN, pinSponsors } from "@/lib/sponsored";
import { useSponsors } from "@/lib/use-sponsors";
import type { MapBounds, RestaurantSummary, RestaurantWithDetails } from "@/lib/types";

const RestaurantMap = dynamic(
  () => import("@/components/RestaurantMap").then(m => m.RestaurantMap),
  { ssr: false }
);

// ── Loading by map area ("All" view) ────────────────────────────────────────────
// The "All" view asks the API only for what the map shows, plus a margin so that small
// pans and every zoom-in are answered from what is already loaded.

/** Wait this long after the map settles (or a filter changes) before asking the server. */
const FETCH_DEBOUNCE_MS = 250;
/** How long the "All" view waits for the map's first report before loading without an area. */
const MAP_WAIT_MS = 6000;
/** Extra area requested around the viewport, as a fraction of its size on each side. */
const BOUNDS_MARGIN = 0.5;

function padBounds(b: MapBounds): MapBounds {
  const dLat = (b.north - b.south) * BOUNDS_MARGIN;
  const dLng = (b.east - b.west) * BOUNDS_MARGIN;
  // Rounded outwards to 3 decimals (~100 m) to keep the URL short.
  const down = (v: number) => Math.floor(v * 1000) / 1000;
  const up   = (v: number) => Math.ceil(v * 1000) / 1000;
  return {
    south: Math.max(down(b.south - dLat), -90),
    north: Math.min(up(b.north + dLat), 90),
    west:  Math.max(down(b.west - dLng), -180),
    east:  Math.min(up(b.east + dLng), 180),
  };
}

function containsBounds(outer: MapBounds, inner: MapBounds): boolean {
  return outer.south <= inner.south && outer.north >= inner.north
      && outer.west  <= inner.west  && outer.east  >= inner.east;
}

function inBounds(r: RestaurantSummary, b: MapBounds): boolean {
  return r.lat >= b.south && r.lat <= b.north && r.lng >= b.west && r.lng <= b.east;
}

/** What the list currently on screen was loaded with. */
interface Loaded {
  filters: string;
  state: string;
  /** Area that was requested; null = no area restriction. */
  box: MapBounds | null;
  /** False when the server cut the result at its row limit. */
  complete: boolean;
}

export default function Home() {
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"map" | "list">("map");
  const [selected, setSelected]     = useState<string | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const cardScrollRef = useRef<HTMLDivElement>(null);
  const [infoOpen, setInfoOpen]     = useState(false);
  const [chatOpen, setChatOpen]     = useState(false);
  const [chatUsed, setChatUsed]     = useState(false); // stays mounted, so closing keeps the conversation
  const [menuOpen, setMenuOpen]     = useState(false);
  const [state, setState] = useState("all");
  const [confidence, setConfidence] = useState("");
  const [search, setSearch] = useState("");
  const [buffetsOnly, setBuffetsOnly] = useState(true);
  const [schedule, setSchedule] = useState("");
  const [openNow, setOpenNow] = useState(false);
  const [visitedOnly, setVisitedOnly] = useState(false);
  const [visitedIds, setVisitedIds] = useState<Set<string>>(() => new Set());
  const [showDiscontinued, setShowDiscontinued] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("score");
  const [nearMe, setNearMe] = useState(false);
  const [locating, setLocating] = useState(false);
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [detail, setDetail] = useState<RestaurantWithDetails | null>(null);
  // Match count of the last load, kept with the filters it answers (for search analytics).
  const [matches, setMatches] = useState<{ filters: string; total: number } | null>(null);
  const loaded = useRef<Loaded | null>(null);
  const requestSeq = useRef(0);
  const focusSeq = useRef(0);

  const updateUrlParam = useCallback((key: string, value: string | null) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!value) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    window.history.replaceState(null, "", url.pathname + url.search);
  }, []);

  // Hydrate URL params (?region=, ?place=, ?view=list) and visited localStorage on mount.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reg = params.get("region")?.toLowerCase();
    if (reg && REGION_DEFS[reg]) setState(reg);
    const v = params.get("view");
    if (v === "list") setView("list");
    const place = params.get("place");
    if (place && /^[A-Za-z0-9_-]{10,255}$/.test(place)) setSelected(place);

    const saved = new Set<string>();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith("visited_") && localStorage.getItem(k) === "true") {
          saved.add(k.slice("visited_".length));
        }
      }
    } catch {
      // ignore storage errors
    }
    if (saved.size > 0) setVisitedIds(saved);
  }, []);

  // Usage counts for the admin dashboard: metros picked and restaurants opened, never the location.
  useEffect(() => { if (state !== "all") recordEvent({ event: "region_view", region: state }); }, [state]);
  useEffect(() => { if (selected) recordEvent({ event: "listing_view", place: selected }); }, [selected]);

  const handleStateChange = useCallback((next: string) => {
    setNearMe(false);
    setState(next);
    updateUrlParam("region", next === "all" ? null : next);
    trackFilter("region", next === "all" ? "" : next);
  }, [updateUrlParam]);

  const handleViewChange = useCallback((next: "map" | "list") => {
    setView(next);
    updateUrlParam("view", next === "list" ? "list" : null);
  }, [updateUrlParam]);

  const handleNearMe = useCallback(() => {
    if (locating) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoNotice("Location is not supported by your browser.");
      return;
    }
    setLocating(true);
    setGeoNotice(null);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(loc);
        setNearMe(true);
        trackFilter("near_me", true); // never the coordinates
        setState("all");
        updateUrlParam("region", null);
        setSortBy("distance");
        setFocusTarget({ lat: loc.lat, lng: loc.lng, zoom: 11, seq: ++focusSeq.current });
        setLocating(false);
      },
      () => {
        setLocating(false);
        setGeoNotice("Couldn't access your location. Allow location access or pick a region.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60 * 1000 },
    );
  }, [locating, updateUrlParam]);

  useEffect(() => {
    if (!geoNotice) return;
    const t = setTimeout(() => setGeoNotice(null), 4500);
    return () => clearTimeout(t);
  }, [geoNotice]);

  const handleVisitedChange = useCallback((placeId: string, isVisited: boolean) => {
    setVisitedIds(prev => {
      const next = new Set(prev);
      if (isVisited) next.add(placeId);
      else next.delete(placeId);
      return next;
    });
  }, []);

  // "All" loads by map area. A text search is the exception: it should find a restaurant
  // anywhere, not just on screen. Specific regions are small and load whole, as before.
  const byArea = state === "all" && !search && !mapUnavailable;
  // Outside the "All" view the viewport is irrelevant, so map movement must not re-run the loader.
  const area = byArea ? bounds : null;

  useEffect(() => {
    if (byArea && !area) return; // the map reports its bounds once it has settled

    const filters = [state, confidence, search, buffetsOnly].join("|");
    const prev = loaded.current;
    const covered = prev?.filters === filters && (
      prev.box === null ||
      (area !== null && prev.complete && containsBounds(prev.box, area))
    );
    if (covered) return;

    const box = area ? padBounds(area) : null;
    const seq = ++requestSeq.current;
    const controller = new AbortController();
    // First load and region switches go out at once; pans, zooms and typing are debounced.
    const delay = !prev || (!byArea && prev.state !== state) ? 0 : FETCH_DEBOUNCE_MS;

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({ state, min_score: "30", fields: "lite" });
        if (!buffetsOnly) params.set("buffets_only", "false");
        if (confidence) params.set("confidence", confidence);
        if (search)     params.set("search", search);
        if (box)        params.set("bbox", [box.west, box.south, box.east, box.north].join(","));
        const res = await fetch(`/api/restaurants?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (seq !== requestSeq.current) return; // a newer request has been issued since
        const rows: RestaurantSummary[] = data.restaurants ?? [];
        setRestaurants(rows);
        setMatches({ filters, total: data.total ?? rows.length });
        loaded.current = { filters, state, box, complete: (data.total ?? rows.length) <= rows.length };
      } catch {
        // Superseded or failed: keep showing what we have.
      } finally {
        if (seq === requestSeq.current) setLoading(false);
      }
    }, delay);

    return () => { clearTimeout(timer); controller.abort(); };
  }, [state, confidence, search, buffetsOnly, area, byArea]);

  // A confidence filter can empty the results by itself, so it is not reported as a gap.
  const searchTotal = matches?.filters === [state, confidence, search, buffetsOnly].join("|") ? matches.total : null;
  useTrackSearch(search, searchTotal, `map:${state}`, confidence === "");

  const handleMapUnavailable = useCallback(() => setMapUnavailable(true), []);

  // The map reports on every idle, moved or not; ignore reports that change nothing.
  const handleBoundsChange = useCallback((b: MapBounds) => {
    setBounds(prev =>
      prev && prev.south === b.south && prev.north === b.north && prev.west === b.west && prev.east === b.east
        ? prev
        : b);
  }, []);

  // If the map never reports (blocked script, bad key), stop waiting and load without an area.
  useEffect(() => {
    if (bounds) return;
    const t = setTimeout(() => setMapUnavailable(true), MAP_WAIT_MS);
    return () => clearTimeout(t);
  }, [bounds]);

  // The detail panel opens at once from the list's summary row, then upgrades to the
  // full row (phone, website, every photo, buffet evidence).
  const handleSelect = useCallback((placeId: string) => {
    setSelected(placeId);
    updateUrlParam("place", placeId);
    setDetail(prev => prev?.place_id === placeId
      ? prev
      : restaurants.find(r => r.place_id === placeId) ?? null);
  }, [restaurants, updateUrlParam]);

  const closeDetail = useCallback(() => {
    setSelected(null);
    setDetail(null);
    updateUrlParam("place", null);
  }, [updateUrlParam]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    fetch(`/api/restaurants?place_id=${encodeURIComponent(selected)}`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        const full: RestaurantWithDetails | undefined = data?.restaurants?.[0];
        if (!cancelled && full?.place_id === selected) setDetail(full);
      })
      .catch(() => {}); // the summary row stays on screen
    return () => { cancelled = true; };
  }, [selected]);

  const handleBuffetsOnlyChange = (v: boolean) => {
    setBuffetsOnly(v);
    if (!v) setSchedule("");
    trackFilter("all_restaurants", !v);
  };

  const distances = useMemo(() => {
    if (!userLocation) return null;
    const m: Record<string, number> = {};
    for (const r of restaurants) {
      if (r.lat != null && r.lng != null) {
        m[r.place_id] = distanceMiles(userLocation.lat, userLocation.lng, r.lat, r.lng);
      }
    }
    return m;
  }, [restaurants, userLocation]);

  const discontinuedCount = useMemo(() => {
    const scope = area ? restaurants.filter(r => inBounds(r, area)) : restaurants;
    return scope.filter(r => r.buffet_schedule === "DISCONTINUED").length;
  }, [restaurants, area]);

  // Pins: everything loaded (including the margin around the viewport), after client filters.
  const mapRestaurants = useMemo(() => {
    return restaurants.filter(r => {
      if (buffetsOnly && !showDiscontinued && r.buffet_schedule === "DISCONTINUED") return false;
      if (schedule && r.buffet_schedule !== schedule) return false;
      if (openNow && isOpenNow(r) !== true) return false;
      if (visitedOnly && !visitedIds.has(r.place_id)) return false;
      return true;
    });
  }, [restaurants, buffetsOnly, showDiscontinued, schedule, openNow, visitedOnly, visitedIds]);

  // Cards, list and the count: in the "All" view, only what the map is showing, sorted.
  const displayRestaurants = useMemo(() => {
    const base = area ? mapRestaurants.filter(r => inBounds(r, area)) : mapRestaurants;
    if (sortBy === "score") return base;
    const sorted = [...base];
    if (sortBy === "distance" && distances) {
      sorted.sort((a, b) => (distances[a.place_id] ?? Infinity) - (distances[b.place_id] ?? Infinity));
    } else if (sortBy === "rating") {
      sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0));
    } else if (sortBy === "reviews") {
      sorted.sort((a, b) => (b.review_count ?? 0) - (a.review_count ?? 0) || (b.rating ?? 0) - (a.rating ?? 0));
    }
    return sorted;
  }, [mapRestaurants, area, sortBy, distances]);

  // Sponsored spots go first in a chosen metro, or on the "All" map once it's zoomed in to
  // about one. Never while searching: someone looking for a name should get that name first.
  const sponsors = useSponsors();
  const { rows: listed, pinned } = useMemo(() => {
    const local = state !== "all" || (area !== null && area.north - area.south <= MAX_SPAN);
    return pinSponsors(displayRestaurants, search || !local ? [] : sponsors, state === "all" ? null : state);
  }, [displayRestaurants, sponsors, search, state, area]);

  // Cards added in front leave the strip snapped to the old first card, hiding the new ones.
  const pinnedKey = [...pinned].join();
  useEffect(() => { if (pinnedKey) cardScrollRef.current?.scrollTo({ left: 0 }); }, [pinnedKey]);

  const sharedFilterProps = {
    state,
    confidence,
    search,
    buffetsOnly,
    schedule,
    onStateChange: handleStateChange,
    onConfidenceChange: (c: string) => { setConfidence(c); trackFilter("confidence", c); },
    onSearchChange: setSearch,
    onBuffetsOnlyChange: handleBuffetsOnlyChange,
    onScheduleChange: (s: string) => { setSchedule(s); trackFilter("schedule", s); },
    nearMe,
    locating,
    onNearMe: handleNearMe,
    openNow,
    onOpenNowChange: (v: boolean) => { setOpenNow(v); trackFilter("open_now", v); },
    visitedOnly,
    visitedCount: visitedIds.size,
    onVisitedOnlyChange: (v: boolean) => { setVisitedOnly(v); trackFilter("visited", v); },
    sortBy,
    onSortByChange: (s: SortOption) => { setSortBy(s); trackFilter("sort", s === "score" ? "" : s); },
    hasUserLocation: !!userLocation,
    showDiscontinued,
    discontinuedCount: buffetsOnly ? discontinuedCount : 0,
    onShowDiscontinuedChange: (v: boolean) => { setShowDiscontinued(v); trackFilter("show_discontinued", v); },
  };

  // Only the very first load shows a spinner; after that the previous results stay up
  // until the new ones replace them.
  const initialLoading = loading && restaurants.length === 0;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[var(--bg)]">

      {/* ── Map (always rendered underneath) ───────────────────────── */}
      <RestaurantMap
        restaurants={mapRestaurants}
        selected={selected}
        region={state}
        onSelect={handleSelect}
        onBoundsChange={handleBoundsChange}
        onUnavailable={handleMapUnavailable}
        userLocation={userLocation}
        focusTarget={focusTarget}
      />

      {/* ── Restaurant detail sidebar ────────────────────────────────── */}
      <RestaurantDetail
        restaurant={detail}
        onClose={closeDetail}
        onVisitedChange={handleVisitedChange}
      />

      {/* ── Geolocation notice toast ─────────────────────────────────── */}
      <AnimatePresence>
        {geoNotice && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-40 rounded-full bg-[var(--text)] px-4 py-2 text-xs font-medium text-white shadow-lg"
          >
            {geoNotice}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Submit modal ─────────────────────────────────────────────── */}
      <SubmitRestaurantModal open={submitOpen} onClose={() => setSubmitOpen(false)} />

      {/* ── Header ──────────────────────────────────────────────────── */}
      <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-safe pt-4 pb-2">
        <div className="flex items-center gap-2">
          <img src="/icon.png" alt="BuffetFindr" className="w-8 h-8 rounded-xl object-cover" />
          <div>
            <h1 className="text-base font-bold leading-none text-[var(--text)]">Buffet Findr</h1>
            <p className="text-[10px] text-[var(--muted)] leading-none mt-0.5">
              {initialLoading ? "Loading…" : buffetsOnly ? `${displayRestaurants.length} buffets near you` : `${displayRestaurants.length} Indian restaurants`}
            </p>
          </div>
        </div>

        {/* Right side: cities + submit + view toggle */}
        <div className="flex items-center gap-2">
        <nav aria-label="About and contact" className="hidden lg:flex items-center rounded-full border border-[var(--border)] bg-white px-1.5 shadow-sm">
          <button type="button" onClick={() => setInfoOpen(true)} className={NAV_LINK}>About</button>
          <Link href="/old/for-restaurants" className={NAV_LINK}>For Restaurants</Link>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={NAV_LINK}>Contact Us</a>
        </nav>
        <NewSiteLink
          look="pill"
          href={state === "all" ? "/" : `/?region=${state}`}
        />
        <Link
          href="/buffets"
          className="hidden sm:flex items-center gap-1 rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-sm hover:bg-gray-50 transition-colors"
        >
          <Globe2 size={13} className="text-brand-500" /> {REGION_KEYS.length} Cities
        </Link>
        <button
          onClick={() => setSubmitOpen(true)}
          className="hidden sm:flex items-center gap-1 rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-sm hover:bg-gray-50 transition-colors"
        >
          <span className="text-sm leading-none">+</span> Submit
        </button>
        {CHAT_ENABLED && (
          <button
            onClick={() => { setChatOpen(true); setChatUsed(true); }}
            aria-label="Ask about buffets"
            // The header has no room on phones, so there it floats: under the header over the map,
            // and bottom-right over the list, whose filters sit where the map would be.
            className={`${
              view === "map" ? "absolute top-full right-4" : "fixed bottom-6 right-4"
            } sm:static flex h-11 w-11 sm:h-auto sm:w-auto items-center justify-center gap-1 rounded-full border border-[var(--border)] bg-white sm:px-2.5 sm:py-1.5 text-xs font-semibold text-[var(--text)] shadow-md sm:shadow-sm hover:bg-gray-50 transition-colors`}
          >
            <MessageCircle className="h-5 w-5 sm:h-[13px] sm:w-[13px] text-brand-500" />
            <span className="hidden sm:inline">Ask</span>
          </button>
        )}

        {/* View toggle */}
        <div className="flex rounded-xl overflow-hidden border border-[var(--border)] bg-white shadow-sm">
          <button
            onClick={() => handleViewChange("map")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
              view === "map" ? "bg-brand-500 text-white" : "text-[var(--muted)]"
            }`}
          >
            <Map size={13} /> Map
          </button>
          <button
            onClick={() => handleViewChange("list")}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors ${
              view === "list" ? "bg-brand-500 text-white" : "text-[var(--muted)]"
            }`}
          >
            <List size={13} /> List
          </button>
        </div>

        {/* Phones and tablets: the links that don't fit in the header */}
        <div className="relative lg:hidden" onKeyDown={e => { if (e.key === "Escape") setMenuOpen(false); }}>
          <button
            type="button"
            onClick={() => setMenuOpen(o => !o)}
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            className="flex items-center gap-1 rounded-full border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text)] shadow-sm hover:bg-gray-50 transition-colors"
          >
            <Menu size={13} /> Menu
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0" onClick={() => setMenuOpen(false)} />
              <nav
                id="site-menu"
                aria-label="Menu"
                onClick={() => setMenuOpen(false)}
                className="absolute right-0 top-full mt-2 w-52 overflow-hidden rounded-2xl border border-[var(--border)] bg-white py-1 shadow-xl"
              >
                <NewSiteLink look="menu" href={state === "all" ? "/" : `/?region=${state}`} />
                <button type="button" onClick={() => setInfoOpen(true)} className={MENU_ITEM}>About</button>
                <Link href="/old/for-restaurants" className={MENU_ITEM}>For Restaurants</Link>
                <a href={`mailto:${SUPPORT_EMAIL}`} className={MENU_ITEM}>Contact Us</a>
                <Link href="/buffets" className={`${MENU_ITEM} sm:hidden`}>All {REGION_KEYS.length} Cities</Link>
                <button type="button" onClick={() => setSubmitOpen(true)} className={`${MENU_ITEM} sm:hidden`}>Submit a Buffet</button>
              </nav>
            </>
          )}
        </div>
        </div>
      </div>

      {/* ── List view overlay ────────────────────────────────────────── */}
      <AnimatePresence>
        {view === "list" && (
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            className="absolute inset-0 z-10 flex flex-col bg-[var(--bg)]"
          >
            {/* Spacer for header */}
            <div className="h-16 flex-shrink-0" />

            {/* Filters */}
            <div className="px-4 pt-3 pb-2 bg-[var(--bg)] sticky top-16 z-10">
              <FilterBar {...sharedFilterProps} />
            </div>

            {/* List */}
            {initialLoading ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader2 size={24} className="animate-spin text-brand-500" />
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto px-4 pb-8 pt-1">
                <div className="flex flex-col gap-2 max-w-2xl mx-auto">
                  {listed.map(r => (
                    <RestaurantCard
                      key={r.place_id}
                      restaurant={r}
                      selected={selected === r.place_id}
                      distanceMi={distances?.[r.place_id] ?? null}
                      visited={visitedIds.has(r.place_id)}
                      sponsored={pinned.has(r.place_id)}
                      onClick={() => handleSelect(r.place_id)}
                    />
                  ))}
                  {displayRestaurants.length === 0 && (
                    <div className="py-16 text-center text-[var(--muted)]">
                      No restaurants found for this filter.
                    </div>
                  )}
                </div>
              </div>
            )}

          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Bottom sheet: selected restaurant (map mode) ─────────────── */}
      <AnimatePresence>
        {view === "map" && (
          <motion.div
            initial={{ y: 0 }}
            animate={{ y: 0 }}
            className="absolute bottom-0 left-0 right-0 z-20 flex flex-col"
          >
            {/* Filter bar always visible on map */}
            <div className="px-4 pb-2 pt-2">
              <FilterBar {...sharedFilterProps} />
            </div>

            {/* Horizontal card scroll with arrow nav */}
            <div className="relative">
              {/* Left arrow */}
              <button
                onClick={() => cardScrollRef.current?.scrollBy({ left: -290, behavior: "smooth" })}
                className="absolute left-1 top-1/2 -translate-y-1/2 z-10 hidden md:flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-card text-[var(--text)] hover:shadow-card-hover transition-shadow"
                style={{ bottom: "1.5rem" }}
              >
                <ChevronLeft size={16} />
              </button>

              <div
                ref={cardScrollRef}
                className="flex gap-3 px-10 pb-6 overflow-x-auto no-scrollbar"
                style={{ scrollSnapType: "x mandatory" }}
              >
                {initialLoading ? (
                  <div className="min-w-[260px] h-[208px] rounded-2xl bg-white shadow-card flex items-center justify-center">
                    <Loader2 size={20} className="animate-spin text-brand-500" />
                  </div>
                ) : (
                  listed.slice(0, 20).map(r => (
                    <div key={r.place_id} style={{ scrollSnapAlign: "start" }}>
                      <RestaurantCard
                        restaurant={r}
                        selected={selected === r.place_id}
                        distanceMi={distances?.[r.place_id] ?? null}
                        visited={visitedIds.has(r.place_id)}
                        sponsored={pinned.has(r.place_id)}
                        compact
                        onClick={() => handleSelect(r.place_id)}
                      />
                    </div>
                  ))
                )}
              </div>

              {/* Right arrow */}
              <button
                onClick={() => cardScrollRef.current?.scrollBy({ left: 290, behavior: "smooth" })}
                className="absolute right-1 top-1/2 -translate-y-1/2 z-10 hidden md:flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-card text-[var(--text)] hover:shadow-card-hover transition-shadow"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── General chat sheet ──────────────────────────────────────── */}
      {chatUsed && (
        <div className={chatOpen ? "" : "hidden"}>
          <div className="absolute inset-0 z-30 bg-black/40" onClick={() => setChatOpen(false)} />
          <div className="absolute bottom-0 left-0 right-0 z-40 mx-auto max-w-lg rounded-t-2xl bg-white px-3 pt-2 pb-6 shadow-2xl max-h-[85dvh] overflow-y-auto">
            <div className="flex justify-end">
              <button
                onClick={() => setChatOpen(false)}
                aria-label="Close chat"
                className="p-1.5 rounded-full hover:bg-black/5 text-[var(--muted)] transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <RestaurantChat />
          </div>
        </div>
      )}

      {/* Below the header on the map (cards fill the bottom), bottom corner over the list.
          On phones the floating Ask button takes those spots, so the bubble moves clear of it. */}
      <SponsorBubble
        key={view}
        className={`absolute right-4 z-20 ${
          view === "map"
            ? CHAT_ENABLED ? "top-28 sm:top-16" : "top-16"
            : CHAT_ENABLED ? "bottom-20 sm:bottom-4" : "bottom-4"
        }`}
        hidden={!!selected || infoOpen || menuOpen || submitOpen || chatOpen}
      />

      {/* ── Info sheet ──────────────────────────────────────────────── */}
      <AnimatePresence>
        {infoOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 bg-black/40"
              onClick={() => setInfoOpen(false)}
            />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="absolute bottom-0 left-0 right-0 z-40 rounded-t-2xl bg-white px-5 pt-5 pb-safe pb-8 shadow-2xl max-h-[85dvh] overflow-y-auto"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-2">
                  <img src="/icon.png" alt="BuffetFindr" className="w-8 h-8 rounded-xl object-cover" />
                  <div>
                    <h2 className="text-base font-bold text-[var(--text)]">Buffet Findr</h2>
                    <p className="text-[11px] text-[var(--muted)]">{REGION_KEYS.length} US, Canada, UK &amp; Singapore metros · 2,500+ Indian &amp; South Asian buffets</p>
                  </div>
                </div>
                <button
                  onClick={() => setInfoOpen(false)}
                  className="p-1.5 rounded-full hover:bg-black/5 text-[var(--muted)] transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <p className="text-sm text-[var(--text)] leading-relaxed mb-4">
                Buffet Findr maps Indian and South Asian buffet restaurants across {REGION_KEYS.length} US, Canada, UK &amp; Singapore metro areas including London, Birmingham, Manchester, Toronto, Vancouver, Singapore, NYC, Bay Area, Dallas, Chicago, and more. Restaurants are sourced from Google Places and scored based on reviews, website mentions, and search signals.
              </p>

              <Link
                href="/buffets"
                onClick={() => setInfoOpen(false)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-500 hover:underline mb-5"
              >
                Browse all {REGION_KEYS.length} metro areas →
              </Link>

              <div className="flex flex-col gap-4">
                <Section title="Confidence levels">
                  <Tip color="bg-green-500"  label="High"   text="Multiple reviews + website confirmation. Safe to visit." />
                  <Tip color="bg-yellow-400" label="Medium" text="Some evidence of a buffet. Worth calling ahead." />
                </Section>

                <Section title="How to use">
                  <Tip icon="📍" text="Tap a pin on the map to see restaurant details." />
                  <Tip icon="👆" text="Swipe the cards at the bottom of the map to browse nearby buffets." />
                  <Tip icon="🔍" text="Use the search bar to find a specific restaurant by name." />
                  <Tip icon="🗺️" text="Switch between Map and List view using the toggle in the top right." />
                  <Tip icon="📍" text="Filter by state (DC / MD / VA) or confidence level using the filter bar." />
                </Section>

                <Section title="Know one we missed?">
                  <p className="text-sm text-[var(--muted)] leading-relaxed">
                    Tap <span className="font-semibold text-[var(--text)]">Submit</span> at the top of the screen (on phones, it&apos;s in the Menu) to send us a restaurant. We review all submissions.
                  </p>
                </Section>

                <Link
                  href="/old/for-restaurants"
                  onClick={() => setInfoOpen(false)}
                  className="text-xs text-[var(--muted)] underline hover:text-[var(--text)]"
                >
                  For restaurants
                </Link>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
  );
}

const NAV_LINK = "px-2.5 py-1.5 text-xs font-semibold text-[var(--text)] hover:text-brand-600 transition-colors";
const MENU_ITEM = "block w-full px-4 py-3 text-left text-sm font-semibold text-[var(--text)] hover:bg-brand-50";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)] mb-2">{title}</p>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

function Tip({ icon, color, label, text }: { icon?: string; color?: string; label?: string; text: string }) {
  return (
    <div className="flex items-start gap-2.5">
      {color ? (
        <span className={`mt-0.5 h-2.5 w-2.5 flex-shrink-0 rounded-full ${color}`} />
      ) : (
        <span className="flex-shrink-0 text-base leading-none">{icon}</span>
      )}
      <p className="text-sm text-[var(--text)] leading-snug">
        {label && <span className="font-semibold">{label} — </span>}
        {text}
      </p>
    </div>
  );
}
