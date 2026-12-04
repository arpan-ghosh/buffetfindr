"use client";

import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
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
}

const REGIONS = [
  { value: "all",     label: "All" },
  { value: "dmv",     label: "DMV" },
  { value: "boston",  label: "Boston" },
  { value: "nyc",     label: "NYC" },
  { value: "philly",  label: "Philly" },
  { value: "nj",      label: "NJ" },
  { value: "chicago", label: "Chicago" },
  { value: "seattle", label: "Seattle" },
  { value: "la",      label: "LA" },
  { value: "dallas",  label: "Dallas" },
  { value: "houston", label: "Houston" },
  { value: "miami",   label: "Miami" },
  { value: "atlanta", label: "Atlanta" },
  { value: "bayarea", label: "Bay Area" },
  { value: "phoenix", label: "Phoenix" },
  { value: "columbus",   label: "Columbus" },
  { value: "cincinnati", label: "Cincinnati" },
  { value: "cleveland",  label: "Cleveland" },
  { value: "austin",      label: "Austin" },
  { value: "sanantonio",  label: "San Antonio" },
  { value: "sandiego",    label: "San Diego" },
  { value: "sacramento",  label: "Sacramento" },
  { value: "lasvegas",    label: "Las Vegas" },
  { value: "detroit",     label: "Detroit" },
  { value: "minneapolis", label: "Twin Cities" },
  { value: "denver",      label: "Denver" },
  { value: "tampa",       label: "Tampa" },
  { value: "orlando",     label: "Orlando" },
  { value: "charlotte",   label: "Charlotte" },
  { value: "raleigh",     label: "Raleigh" },
  { value: "indianapolis",label: "Indianapolis" },
  { value: "pittsburgh",  label: "Pittsburgh" },
  { value: "portland",    label: "Portland" },
  { value: "stlouis",     label: "St. Louis" },
  { value: "kansascity",  label: "Kansas City" },
  { value: "nashville",   label: "Nashville" },
  { value: "saltlakecity",label: "Salt Lake City" },
  { value: "ct",          label: "Connecticut" },
  { value: "milwaukee",   label: "Milwaukee" },
  { value: "jacksonville",label: "Jacksonville" },
  { value: "centralvalley",label: "Central Valley" },
  { value: "upstateny",   label: "Upstate NY" },
  { value: "neworleans",  label: "New Orleans" },
  { value: "oklahomacity",label: "Oklahoma City" },
  { value: "louisville",  label: "Louisville" },
  { value: "memphis",     label: "Memphis" },
  { value: "omaha",       label: "Omaha" },
  { value: "tucson",      label: "Tucson" },
  { value: "albuquerque", label: "Albuquerque" },
  { value: "birmingham",  label: "Birmingham" },
];

const CONFIDENCE = [
  { value: "", label: "All" },
  { value: "HIGH", label: "Verified" },
  { value: "MEDIUM", label: "Likely" },
];

const SCHEDULES = [
  { value: "",             label: "All" },
  { value: "WEEKEND_ONLY", label: "Weekend" },
  { value: "WEEKDAY_ONLY", label: "Weekday" },
  { value: "BOTH",         label: "Both" },
];

export function FilterBar({ state, confidence, search, buffetsOnly, schedule, onStateChange, onConfidenceChange, onSearchChange, onBuffetsOnlyChange, onScheduleChange }: Props) {
  return (
    <div className="flex flex-col gap-2">
      {/* Search */}
      <div className="relative">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
        <input
          type="text"
          placeholder="Search restaurants..."
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          className="w-full rounded-xl bg-white border border-[var(--border)] pl-9 pr-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400 transition-all placeholder:text-[var(--muted)]"
        />
      </div>

      {/* Region pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {REGIONS.map(s => (
          <button
            key={s.value}
            onClick={() => onStateChange(s.value)}
            className={cn(
              "flex-shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
              state === s.value
                ? "bg-brand-500 text-white shadow-sm"
                : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-brand-300"
            )}
          >
            {s.label}
          </button>
        ))}

        <div className="h-4 w-px bg-[var(--border)] self-center mx-1 flex-shrink-0" />

        {CONFIDENCE.map(c => (
          <button
            key={c.value}
            onClick={() => onConfidenceChange(c.value)}
            className={cn(
              "flex-shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
              confidence === c.value
                ? "bg-[var(--text)] text-white shadow-sm"
                : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-gray-400"
            )}
          >
            {c.label}
          </button>
        ))}

        <div className="h-4 w-px bg-[var(--border)] self-center mx-1 flex-shrink-0" />

        <button
          onClick={() => onBuffetsOnlyChange(!buffetsOnly)}
          className={cn(
            "flex-shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
            buffetsOnly
              ? "bg-[var(--gold,#D4891A)] text-white shadow-sm"
              : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-yellow-400"
          )}
        >
          {buffetsOnly ? "🍛 Buffets" : "🍽️ All restaurants"}
        </button>

        {buffetsOnly && <>
          <div className="h-4 w-px bg-[var(--border)] self-center mx-1 flex-shrink-0" />
          {SCHEDULES.map(s => (
            <button
              key={s.value}
              onClick={() => onScheduleChange(s.value)}
              className={cn(
                "flex-shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
                schedule === s.value
                  ? "bg-[var(--gold,#D4891A)] text-white shadow-sm"
                  : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-yellow-400"
              )}
            >
              {s.label}
            </button>
          ))}
        </>}
      </div>
    </div>
  );
}
