"use client";

// The restaurant page is cached for 30 days, so whatever depends on the time is worked out
// here, in the visitor's browser.
import { useEffect, useState } from "react";
import { isOpenNow, todayName } from "@/lib/utils";

export function OpenBadge({ hours, state }: { hours: string[]; state: string }) {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => setOpen(isOpenNow({ hours, state })), [hours, state]);
  if (open === null) return null;
  return open
    ? <span className="badge-open shadow">Open Now</span>
    : <span className="badge-closed shadow">Closed</span>;
}

export function HoursRows({ lines, state }: { lines: string[]; state: string }) {
  const [today, setToday] = useState("");
  useEffect(() => setToday(todayName(state)), [state]);
  return (
    <div className="flex flex-col gap-1.5">
      {lines.map(line => {
        const [day, ...rest] = line.split(": ");
        const isToday = day === today;
        return (
          <div key={day} className={`flex justify-between text-sm gap-4 ${isToday ? "font-semibold text-[var(--text)]" : "text-[var(--muted)]"}`}>
            <span className="w-10 flex-shrink-0">{day.slice(0, 3)}</span>
            <span className="text-right flex-1">{rest.join(": ") || "Closed"}</span>
            {isToday && <span className="badge-open text-[10px] self-center">Today</span>}
          </div>
        );
      })}
    </div>
  );
}
