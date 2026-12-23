"use client";

import { memo } from "react";
import type { RestaurantSummary } from "@/lib/types";
import { formatDistance, shortLocation } from "@/lib/utils";
import { Claim, Photo, Rating, Week } from "./ui";
import { DAYS, answer, hoursOn, weekOf } from "./when";

/** One restaurant in a list. Its first line of facts answers the question for the day being looked at. */
export const Row = memo(function Row({ r, now, day, distance, selected, sponsored, been, onOpen, onHover, compact = false }: {
  r: RestaurantSummary; now: number | null; day: number | null; distance: number | null; selected: boolean; sponsored: boolean; been: boolean;
  onOpen: (id: string) => void; onHover?: (id: string | null) => void; compact?: boolean;
}) {
  const a = now === null ? null : answer(r, now);
  const week = a?.week ?? weekOf(r);
  const hours = day === null ? null : hoursOn(r.hours, day);
  const far = formatDistance(distance, r.state);
  const lit = day === null ? a?.group === "go" || a?.group === "soon" : week[day] === "on";
  return (
    <button
      type="button" className={`bf-row${selected ? " is-selected" : ""}${compact ? " is-compact" : ""}`} aria-current={selected || undefined}
      onClick={() => onOpen(r.place_id)}
      onMouseEnter={onHover && (() => onHover(r.place_id))} onMouseLeave={onHover && (() => onHover(null))}
    >
      <Photo name={r.name} photo={r.photo_refs?.[0]} width={compact ? 420 : 420} />
      <span className="bf-row-text">
        {sponsored && <span className="bf-sponsored">Sponsored</span>}
        <span className="bf-row-name">{r.name}</span>
        <span className={`bf-row-now${lit ? " is-lit" : ""}`}>
          {day === null
            ? a && <><b>{a.buffetText}</b><span>{a.doorText}</span></>
            : <><b>{week[day] === "on" ? `Buffet on ${DAYS[day]}` : "Buffet days unknown"}</b><span>{hours ? (hours === "Closed" ? "Closed" : `Open ${hours}`) : "Hours unknown"}</span></>}
        </span>
        <span className="bf-row-facts"><Rating r={r} /><Claim level={r.buffet_confidence} />{been && <span>Been here</span>}</span>
        <span className="bf-row-foot"><Week week={week} today={a?.today} /><span className="bf-row-place">{shortLocation(r.address ?? "", r.state)}{far && <>, <b>{far}</b></>}</span></span>
      </span>
    </button>
  );
});
