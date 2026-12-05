"use client";

import { useState } from "react";
import {
  Archive,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  Clock,
  Loader2,
  MapPin,
  Navigation,
  Search,
  X,
} from "lucide-react";
import { REGION_META } from "@/lib/region-meta";
import { RegionPickerModal } from "@/components/RegionPickerModal";
import { cn } from "@/lib/utils";

export type SortOption = "score" | "distance" | "rating" | "reviews";

export interface FilterBarProps {
  state: string;
  confidence: string;
  search: string;
  buffetsOnly: boolean;
  schedule: string;
  onStateChange: (s: string) => void;
  onConfidenceChange: (c: string) => void;
  onSearchChange: (s: string) => void;
  onBuffetsOnlyChange: (v: boolean) => void;
  onScheduleChange: (s: string) => void;

  // Optional controls wired by parent
  nearMe?: boolean;
  locating?: boolean;
  onNearMe?: () => void;
  openNow?: boolean;
  onOpenNowChange?: (v: boolean) => void;
  visitedOnly?: boolean;
  visitedCount?: number;
  onVisitedOnlyChange?: (v: boolean) => void;
  sortBy?: SortOption;
  onSortByChange?: (s: SortOption) => void;
  hasUserLocation?: boolean;
  showDiscontinued?: boolean;
  discontinuedCount?: number;
  onShowDiscontinuedChange?: (v: boolean) => void;
}

const CONFIDENCE = [
  { value: "", label: "All" },
  { value: "HIGH", label: "Verified" },
  { value: "MEDIUM", label: "Likely" },
];

const SCHEDULES = [
  { value: "", label: "All" },
  { value: "BOTH", label: "Daily" },
  { value: "WEEKEND_ONLY", label: "Weekend" },
  { value: "WEEKDAY_ONLY", label: "Weekday" },
];

export function FilterBar({
  state,
  confidence,
  search,
  buffetsOnly,
  schedule,
  onStateChange,
  onConfidenceChange,
  onSearchChange,
  onBuffetsOnlyChange,
  onScheduleChange,
  nearMe = false,
  locating = false,
  onNearMe,
  openNow = false,
  onOpenNowChange,
  visitedOnly = false,
  visitedCount = 0,
  onVisitedOnlyChange,
  sortBy = "score",
  onSortByChange,
  hasUserLocation = false,
  showDiscontinued = false,
  discontinuedCount = 0,
  onShowDiscontinuedChange,
}: FilterBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);

  const regionLabel = locating
    ? "Locating…"
    : nearMe
      ? "Near Me"
      : !state || state === "all"
        ? "All Regions"
        : REGION_META[state]?.label ?? state;

  const effectiveSort: SortOption =
    sortBy === "distance" && !hasUserLocation ? "score" : sortBy;

  const showQuickToggleDivider = Boolean(onOpenNowChange || onVisitedOnlyChange);
  const showTrailingDivider = Boolean(
    onSortByChange || (discontinuedCount > 0 && onShowDiscontinuedChange)
  );

  return (
    <div className="flex flex-col gap-2">
      {/* Top row: Region Picker trigger + Search input */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          title={regionLabel}
          aria-label={`Selected region: ${regionLabel}. Click to change region`}
          className="flex flex-shrink-0 items-center gap-1.5 rounded-full bg-brand-500 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-brand-600 active:scale-[0.98] transition-all"
        >
          {locating ? (
            <Loader2 size={14} className="flex-shrink-0 animate-spin" />
          ) : nearMe ? (
            <Navigation size={14} className="flex-shrink-0" />
          ) : (
            <MapPin size={14} className="flex-shrink-0" />
          )}
          <span className="max-w-[130px] sm:max-w-[190px] truncate">{regionLabel}</span>
          <ChevronDown size={14} className="flex-shrink-0 opacity-85" />
        </button>

        <div className="relative flex-1 min-w-0">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"
          />
          <input
            type="text"
            placeholder="Search restaurants..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            className={cn(
              "w-full rounded-xl bg-white/95 backdrop-blur-sm border border-[var(--border)] pl-9 py-2.5 text-sm text-[var(--text)] shadow-sm outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400 transition-all placeholder:text-[var(--muted)]",
              search ? "pr-8" : "pr-3"
            )}
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--border)]/70 text-[var(--muted)] hover:text-[var(--text)] transition-colors"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Second row: Compact scrollable filter pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {/* Confidence pills */}
        {CONFIDENCE.map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => onConfidenceChange(c.value)}
            className={cn(
              "flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
              confidence === c.value
                ? "bg-[var(--text)] text-white shadow-sm"
                : "bg-white/95 border border-[var(--border)] text-[var(--muted)] shadow-sm hover:border-[var(--text)]/40"
            )}
          >
            {c.label}
          </button>
        ))}

        {/* Open Now & Visited pills */}
        {showQuickToggleDivider && (
          <div className="h-4 w-px bg-[var(--border)] self-center mx-0.5 flex-shrink-0" />
        )}

        {onOpenNowChange && (
          <button
            type="button"
            onClick={() => onOpenNowChange(!openNow)}
            aria-pressed={openNow}
            className={cn(
              "flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
              openNow
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white/95 border border-[var(--border)] text-[var(--muted)] shadow-sm hover:border-emerald-400"
            )}
          >
            <Clock size={12} className={openNow ? "text-white" : "text-emerald-600"} />
            Open Now
          </button>
        )}

        {onVisitedOnlyChange && (
          <button
            type="button"
            onClick={() => onVisitedOnlyChange(!visitedOnly)}
            aria-pressed={visitedOnly}
            className={cn(
              "flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
              visitedOnly
                ? "bg-brand-500 text-white shadow-sm"
                : "bg-white/95 border border-[var(--border)] text-[var(--muted)] shadow-sm hover:border-brand-400"
            )}
          >
            <CheckCircle2 size={12} className={visitedOnly ? "text-white" : "text-brand-500"} />
            <span>Visited</span>
            {visitedCount > 0 && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0 text-[10px] font-bold leading-4",
                  visitedOnly
                    ? "bg-white/25 text-white"
                    : "bg-brand-50 text-brand-600"
                )}
              >
                {visitedCount}
              </span>
            )}
          </button>
        )}

        <div className="h-4 w-px bg-[var(--border)] self-center mx-0.5 flex-shrink-0" />

        {/* Buffets toggle */}
        <button
          type="button"
          onClick={() => onBuffetsOnlyChange(!buffetsOnly)}
          aria-pressed={buffetsOnly}
          className={cn(
            "flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
            buffetsOnly
              ? "bg-gold-500 text-white shadow-sm"
              : "bg-white/95 border border-[var(--border)] text-[var(--muted)] shadow-sm hover:border-gold-400"
          )}
        >
          {buffetsOnly ? "🍛 Buffets" : "🍽️ All restaurants"}
        </button>

        {/* Schedule pills */}
        {buffetsOnly && (
          <>
            <div className="h-4 w-px bg-[var(--border)] self-center mx-0.5 flex-shrink-0" />
            {SCHEDULES.map((s) => (
              <button
                key={s.value}
                type="button"
                onClick={() => onScheduleChange(s.value)}
                className={cn(
                  "flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-all",
                  schedule === s.value
                    ? "bg-gold-500 text-white shadow-sm"
                    : "bg-white/95 border border-[var(--border)] text-[var(--muted)] shadow-sm hover:border-gold-400"
                )}
              >
                {s.label}
              </button>
            ))}
          </>
        )}

        {/* Sort & Show Discontinued */}
        {showTrailingDivider && (
          <div className="h-4 w-px bg-[var(--border)] self-center mx-0.5 flex-shrink-0" />
        )}

        {onSortByChange && (
          <div className="relative flex-shrink-0">
            <ArrowUpDown
              size={11}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
            <select
              value={effectiveSort}
              onChange={(e) => onSortByChange(e.target.value as SortOption)}
              aria-label="Sort restaurants"
              className="appearance-none cursor-pointer rounded-full bg-white/95 border border-[var(--border)] pl-7 pr-6 py-1.5 text-xs font-semibold text-[var(--text)] shadow-sm outline-none hover:border-brand-400 focus:border-brand-400 focus:ring-2 focus:ring-brand-500/20 transition-all"
            >
              <option value="score">Best Match</option>
              {hasUserLocation && <option value="distance">Closest</option>}
              <option value="rating">Highest Rated</option>
              <option value="reviews">Most Reviewed</option>
            </select>
            <ChevronDown
              size={12}
              className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)]"
            />
          </div>
        )}

        {discontinuedCount > 0 && onShowDiscontinuedChange && (
          <button
            type="button"
            onClick={() => onShowDiscontinuedChange(!showDiscontinued)}
            aria-pressed={showDiscontinued}
            className={cn(
              "flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all",
              showDiscontinued
                ? "bg-stone-700 text-white shadow-sm"
                : "bg-white/85 border border-dashed border-[var(--border)] text-[var(--muted)] hover:border-stone-400 hover:text-[var(--text)]"
            )}
          >
            <Archive size={11} />
            {showDiscontinued
              ? `Showing ${discontinuedCount} discontinued`
              : `Show ${discontinuedCount} discontinued`}
          </button>
        )}
      </div>

      {/* Region Picker Modal */}
      <RegionPickerModal
        open={pickerOpen}
        selected={state}
        nearMe={nearMe}
        locating={locating}
        onSelect={onStateChange}
        onNearMe={
          onNearMe
            ? () => {
                onNearMe();
                setPickerOpen(false);
              }
            : undefined
        }
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
