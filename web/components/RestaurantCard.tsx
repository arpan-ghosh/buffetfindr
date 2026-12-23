"use client";

import { Check, MapPin, Star } from "lucide-react";
import { motion } from "framer-motion";
import type { RestaurantSummary } from "@/lib/types";
import { cn, isOpenNow, shortLocation, formatDistance, photoUrl } from "@/lib/utils";

interface Props {
  restaurant: RestaurantSummary;
  selected?: boolean;
  onClick?: () => void;
  compact?: boolean;
  distanceMi?: number | null;
  visited?: boolean;
  /** Shown here because of a sponsored spot. */
  sponsored?: boolean;
}

function getScheduleBadge(
  schedule?: RestaurantSummary["buffet_schedule"]
): { label: string; className: string } | null {
  switch (schedule) {
    case "BOTH":
      return { label: "Daily", className: "bg-green-50 text-green-700" };
    case "WEEKEND_ONLY":
      return { label: "Wknd Only", className: "bg-amber-50 text-amber-700" };
    case "WEEKDAY_ONLY":
      return { label: "Wkdy Only", className: "bg-blue-50 text-blue-700" };
    case "DISCONTINUED":
      return { label: "Discontinued", className: "bg-red-50 text-red-700" };
    default:
      return null;
  }
}

export function RestaurantCard({
  restaurant: r,
  selected,
  onClick,
  compact,
  distanceMi,
  visited,
  sponsored,
}: Props) {
  const open = isOpenNow(r);
  const location = shortLocation(r.address ?? "", r.state);
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
  const photo = r.photo_refs?.[0] ? photoUrl(r.photo_refs[0], apiKey, compact ? 420 : 200) : null;
  const distLabel = formatDistance(distanceMi, r.state);
  const scheduleBadge = getScheduleBadge(r.buffet_schedule);

  // ── Compact vertical card (bottom sheet scroll) ──────────────────────────
  if (compact) {
    return (
      <motion.div
        whileTap={{ scale: 0.97 }}
        onClick={onClick}
        className={cn(
          "relative flex flex-col overflow-hidden rounded-2xl bg-white shadow-card cursor-pointer flex-shrink-0",
          "h-[208px] w-[260px]",
          selected && "ring-2 ring-brand-500"
        )}
      >
        <div className="relative h-[116px] flex-shrink-0 bg-gradient-to-br from-brand-100 to-amber-50">
            <div className="absolute inset-0 flex items-center justify-center text-3xl">🍛</div>
          {photo && (
            <img
              src={photo} alt={r.name}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
              onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
          {sponsored && <span className="badge absolute top-2 left-2 bg-white text-[var(--text)] shadow-sm">Sponsored</span>}
          {visited && (
            <div className="absolute top-2 right-2">
              <span className="badge bg-green-600/90 text-white shadow-sm backdrop-blur-sm text-[11px] px-2 py-0.5">
                <Check size={10} strokeWidth={2.5} /> Visited
              </span>
            </div>
          )}
          <div className="absolute bottom-2 left-2 flex gap-1">
            {open === true  && <span className="badge-open">Open</span>}
            {open === false && <span className="badge-closed">Closed</span>}
            {r.buffet_confidence === "HIGH" && <span className="badge bg-brand-500 text-white">Verified</span>}
          </div>
        </div>
        <div className="flex flex-col gap-0.5 px-3 py-2.5 flex-1 min-h-0">
          <h3 className="font-semibold text-sm line-clamp-1 text-[var(--text)]">{r.name}</h3>
          <div className="flex items-center justify-between gap-2 text-[var(--muted)]">
            <div className="flex items-center gap-1 min-w-0">
              <MapPin size={10} className="flex-shrink-0" />
              <span className="text-xs truncate">{location}</span>
            </div>
            {distLabel && (
              <span className="text-xs text-brand-600 font-semibold flex-shrink-0 whitespace-nowrap">
                {distLabel}
              </span>
            )}
          </div>
          {(r.rating || scheduleBadge) && (
            <div className="flex items-center justify-between gap-2 mt-auto pt-1 min-w-0">
              {r.rating ? (
                <div className="flex items-center gap-1 min-w-0">
                  <Star size={10} className="fill-amber-400 text-amber-400 flex-shrink-0" />
                  <span className="text-xs font-semibold">{r.rating}</span>
                  {r.review_count && (
                    <span className="text-xs text-[var(--muted)] truncate">({r.review_count.toLocaleString()})</span>
                  )}
                </div>
              ) : (
                <span />
              )}
              {scheduleBadge && (
                <span className={cn("badge text-[11px] px-2 py-0.5 flex-shrink-0 whitespace-nowrap", scheduleBadge.className)}>
                  {scheduleBadge.label}
                </span>
              )}
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  // ── Horizontal row card (list view) ─────────────────────────────────────
  return (
    <motion.div
      whileTap={{ scale: 0.995 }}
      onClick={onClick}
      className={cn(
        "flex gap-4 p-3 rounded-2xl bg-white shadow-card cursor-pointer transition-shadow duration-150",
        "hover:shadow-card-hover active:scale-[0.998]",
        selected && "ring-2 ring-brand-500"
      )}
    >
      {/* Square thumbnail */}
      <div className="relative h-[88px] w-[88px] flex-shrink-0 rounded-xl overflow-hidden bg-gradient-to-br from-brand-100 to-amber-50">
        <div className="absolute inset-0 flex items-center justify-center text-3xl">🍛</div>
        {photo && (
          <img
            src={photo} alt={r.name}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
            onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        )}
      </div>

      {/* Text column */}
      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-[15px] leading-snug line-clamp-1 text-[var(--text)]">
              {r.name}
            </h3>
            {visited && (
              <span className="badge bg-green-50 text-green-700 flex-shrink-0">
                <Check size={10} strokeWidth={2.5} /> Visited
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[var(--muted)] min-w-0">
            <MapPin size={11} className="flex-shrink-0" />
            <span className="text-xs truncate">{r.address}</span>
            {distLabel && (
              <>
                <span className="text-xs opacity-50 flex-shrink-0">·</span>
                <span className="text-xs text-brand-600 font-semibold flex-shrink-0 whitespace-nowrap">
                  {distLabel}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Badges row */}
        <div className="flex items-center gap-2 flex-wrap mt-2">
          {sponsored && <span className="badge border border-[var(--border)] bg-white text-[var(--text)]">Sponsored</span>}
          {r.rating && (
            <div className="flex items-center gap-0.5">
              <Star size={11} className="fill-amber-400 text-amber-400" />
              <span className="text-xs font-semibold text-[var(--text)]">{r.rating}</span>
              {r.review_count && (
                <span className="text-xs text-[var(--muted)]">({r.review_count.toLocaleString()})</span>
              )}
            </div>
          )}
          {open === true  && <span className="badge-open">Open</span>}
          {open === false && <span className="badge-closed">Closed</span>}
          {r.buffet_confidence === "HIGH"
            ? <span className="badge-high">Verified Buffet</span>
            : <span className="badge-medium">Likely Buffet</span>
          }
          {scheduleBadge && (
            <span className={cn("badge", scheduleBadge.className)}>
              {scheduleBadge.label}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
