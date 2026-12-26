"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Star, MapPin, ChevronRight, Search } from "lucide-react";
import { trackFilter, useTrackSearch } from "@/lib/analytics";
import { pinSponsors } from "@/lib/sponsored";
import { useSponsors } from "@/lib/use-sponsors";
import type { RestaurantSummary } from "@/lib/types";
import { shortLocation, isOpenNow } from "@/lib/utils";

type ScheduleFilter = "" | "BOTH" | "WEEKEND_ONLY" | "WEEKDAY_ONLY";
type SortKey = "score" | "rating" | "reviews";

const SCHEDULE_BADGE: Record<string, { label: string; className: string }> = {
  BOTH:         { label: "Daily",        className: "bg-green-50 text-green-700" },
  WEEKEND_ONLY: { label: "Wknd Only",    className: "bg-amber-50 text-amber-700" },
  WEEKDAY_ONLY: { label: "Wkdy Only",    className: "bg-blue-50 text-blue-700" },
  DISCONTINUED: { label: "Discontinued", className: "bg-red-50 text-red-700" },
};

/** `base` is "/old" on the old design's pages, so their links stay there. */
export function RegionBuffetList({ buffets, region, base = "" }: { buffets: RestaurantSummary[]; region: string; base?: string }) {
  const [query, setQuery] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [schedule, setSchedule] = useState<ScheduleFilter>("");
  const [showDiscontinued, setShowDiscontinued] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>("score");
  // Compute open/closed status after mount to avoid server/client timezone hydration mismatches.
  const [openMap, setOpenMap] = useState<Record<string, boolean | null>>({});

  useEffect(() => {
    const next: Record<string, boolean | null> = {};
    for (const r of buffets) next[r.place_id] = isOpenNow(r);
    setOpenMap(next);
  }, [buffets]);

  const discontinuedCount = useMemo(
    () => buffets.filter(r => r.buffet_schedule === "DISCONTINUED").length,
    [buffets],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = buffets.filter(r => {
      if (!showDiscontinued && r.buffet_schedule === "DISCONTINUED") return false;
      if (verifiedOnly && r.buffet_confidence !== "HIGH") return false;
      if (schedule && r.buffet_schedule !== schedule) return false;
      if (openOnly && openMap[r.place_id] !== true) return false;
      if (q) {
        const hay = `${r.name} ${r.address ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === "rating") {
      sorted.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0));
    } else if (sortBy === "reviews") {
      sorted.sort((a, b) => (b.review_count ?? 0) - (a.review_count ?? 0) || (b.rating ?? 0) - (a.rating ?? 0));
    } else {
      sorted.sort((a, b) => (b.buffet_score ?? 0) - (a.buffet_score ?? 0) || (b.rating ?? 0) - (a.rating ?? 0));
    }
    return sorted;
  }, [buffets, query, verifiedOnly, openOnly, schedule, showDiscontinued, sortBy, openMap]);

  // Not while searching: someone looking for a name should get that name first.
  const sponsors = useSponsors();
  const { rows, pinned } = useMemo(
    () => pinSponsors(filtered, query.trim() ? [] : sponsors, region),
    [filtered, query, sponsors, region],
  );

  useTrackSearch(query, filtered.length, "region_list", !verifiedOnly && !openOnly && !schedule);

  return (
    <div>
      {/* Search + sort + quick filters */}
      <div className="flex flex-col gap-2.5 mb-5">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              placeholder="Filter by restaurant or suburb..."
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="w-full rounded-xl bg-white border border-[var(--border)] pl-9 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400 transition-all placeholder:text-[var(--muted)]"
            />
          </div>
          <select
            aria-label="Sort buffets"
            value={sortBy}
            onChange={e => {
              setSortBy(e.target.value as SortKey);
              trackFilter("sort", e.target.value === "score" ? "" : e.target.value);
            }}
            className="rounded-xl bg-white border border-[var(--border)] px-3 py-2 text-xs font-semibold text-[var(--text)] outline-none focus:ring-2 focus:ring-brand-500/30"
          >
            <option value="score">Best Match</option>
            <option value="rating">Highest Rated</option>
            <option value="reviews">Most Reviewed</option>
          </select>
        </div>

        <div className="flex gap-1.5 flex-wrap items-center">
          <button
            onClick={() => { setVerifiedOnly(!verifiedOnly); trackFilter("confidence", verifiedOnly ? "" : "HIGH"); }}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
              verifiedOnly
                ? "bg-[var(--text)] text-white shadow-sm"
                : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-gray-400"
            }`}
          >
            Verified
          </button>
          <button
            onClick={() => { setOpenOnly(!openOnly); trackFilter("open_now", !openOnly); }}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
              openOnly
                ? "bg-green-600 text-white shadow-sm"
                : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-green-400"
            }`}
          >
            Open Now
          </button>

          <div className="h-4 w-px bg-[var(--border)] mx-0.5" />

          {([
            { value: "", label: "Any Schedule" },
            { value: "BOTH", label: "Daily" },
            { value: "WEEKEND_ONLY", label: "Weekend" },
            { value: "WEEKDAY_ONLY", label: "Weekday" },
          ] as const).map(s => (
            <button
              key={s.value}
              onClick={() => { setSchedule(s.value); trackFilter("schedule", s.value); }}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                schedule === s.value
                  ? "bg-[var(--gold,#D4891A)] text-white shadow-sm"
                  : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-amber-400"
              }`}
            >
              {s.label}
            </button>
          ))}

          {discontinuedCount > 0 && (
            <button
              onClick={() => { setShowDiscontinued(!showDiscontinued); trackFilter("show_discontinued", !showDiscontinued); }}
              className={`ml-auto rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${
                showDiscontinued
                  ? "bg-red-100 text-red-700"
                  : "text-[var(--muted)] hover:text-[var(--text)] underline"
              }`}
            >
              {showDiscontinued ? "Showing" : "Show"} {discontinuedCount} discontinued
            </button>
          )}
        </div>
      </div>

      {/* Results count */}
      <p className="text-xs text-[var(--muted)] mb-3">
        Showing {filtered.length} of {buffets.length} {buffets.length === 1 ? "buffet" : "buffets"}
      </p>

      {/* Restaurant list */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[var(--border)] p-10 text-center">
          <p className="text-sm text-[var(--muted)]">No buffets match these filters.</p>
          <button
            onClick={() => {
              setQuery("");
              setVerifiedOnly(false);
              setOpenOnly(false);
              setSchedule("");
            }}
            className="mt-3 text-xs font-semibold text-brand-500 hover:underline"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map(r => {
            const location = shortLocation(r.address ?? "", r.state);
            const open = openMap[r.place_id];
            const sched = r.buffet_schedule ? SCHEDULE_BADGE[r.buffet_schedule] : null;
            return (
              <Link
                key={r.place_id}
                href={`${base}/restaurant/${r.place_id}`}
                className="flex items-start gap-3 rounded-2xl bg-white border border-[var(--border)] p-4 hover:border-brand-300 hover:shadow-sm transition-all group"
              >
                {/* Thumbnail */}
                <div className="h-16 w-16 flex-shrink-0 rounded-xl overflow-hidden bg-amber-50 flex items-center justify-center text-2xl">
                  {r.photo_refs?.[0]
                    ? <img src={`/api/photo?ref=${encodeURIComponent(r.photo_refs[0])}&w=200`} alt="" className="h-full w-full object-cover" loading="lazy" />
                    : "🍛"}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[var(--text)] leading-tight group-hover:text-brand-600 transition-colors truncate">
                      {r.name}
                    </h2>
                    {r.buffet_confidence === "HIGH" && (
                      <span className="badge badge-high flex-shrink-0">Verified</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    {r.rating != null && r.rating > 0 && (
                      <div className="flex items-center gap-1">
                        <Star size={11} className="fill-amber-400 text-amber-400" />
                        <span className="text-xs font-medium">{r.rating}</span>
                        {r.review_count != null && r.review_count > 0 && (
                          <span className="text-[11px] text-[var(--muted)]">
                            ({r.review_count.toLocaleString()})
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center gap-1 text-xs text-[var(--muted)]">
                      <MapPin size={11} />
                      <span className="truncate">{location}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    {pinned.has(r.place_id) && <span className="badge border border-[var(--border)] bg-white text-[var(--text)]">Sponsored</span>}
                    {open === true && <span className="badge-open">Open Now</span>}
                    {open === false && <span className="badge-closed">Closed</span>}
                    {sched && (
                      <span className={`badge ${sched.className}`}>{sched.label}</span>
                    )}
                  </div>
                </div>

                <ChevronRight size={14} className="text-[var(--muted)] mt-1 flex-shrink-0 group-hover:text-brand-500 transition-colors" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
