"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, ChevronRight, MapPin } from "lucide-react";
import { REGION_GROUPS, type RegionGroup } from "@/lib/region-meta";
import { trackFilter, useTrackSearch } from "@/lib/analytics";

export interface CityEntry {
  key: string;
  label: string;
  description: string;
  group: RegionGroup;
  count: number;
  verifiedCount: number;
}

export function CitiesDirectory({ cities }: { cities: CityEntry[] }) {
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<RegionGroup | "All">("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cities.filter(c => {
      if (groupFilter !== "All" && c.group !== groupFilter) return false;
      if (!q) return true;
      return (
        c.label.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.key.toLowerCase().includes(q)
      );
    });
  }, [cities, query, groupFilter]);

  useTrackSearch(query, filtered.length, "city_directory", groupFilter === "All");

  const sections = useMemo(() => {
    return REGION_GROUPS
      .map(group => ({
        group,
        items: filtered
          .filter(c => c.group === group)
          .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      }))
      .filter(s => s.items.length > 0);
  }, [filtered]);

  return (
    <div>
      {/* Search + group filter */}
      <div className="flex flex-col gap-3 mb-6">
        <div className="relative">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="text"
            placeholder={`Search ${cities.length} US, Canada, UK & Singapore metros, cities, or states...`}
            value={query}
            onChange={e => setQuery(e.target.value)}
            className="w-full rounded-xl bg-white border border-[var(--border)] pl-10 pr-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400 transition-all placeholder:text-[var(--muted)]"
          />
        </div>

        <div className="flex gap-2 flex-wrap">
          {(["All", ...REGION_GROUPS] as const).map(g => (
            <button
              key={g}
              onClick={() => { setGroupFilter(g); trackFilter("city_group", g === "All" ? "" : g); }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                groupFilter === g
                  ? "bg-brand-500 text-white shadow-sm"
                  : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-brand-300"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped city grids */}
      {sections.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[var(--border)] p-10 text-center">
          <p className="text-sm text-[var(--muted)]">
            No metro area matches &ldquo;{query.trim()}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          {sections.map(section => (
            <section key={section.group}>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  {section.group}
                </h2>
                <span className="text-xs text-[var(--muted)]">
                  {section.items.length} {section.items.length === 1 ? "metro" : "metros"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {section.items.map(city => (
                  <Link
                    key={city.key}
                    href={`/buffets/${city.key}`}
                    className="flex items-start justify-between gap-3 rounded-2xl bg-white border border-[var(--border)] p-4 hover:border-brand-300 hover:shadow-sm transition-all group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <MapPin size={13} className="text-brand-500 flex-shrink-0" />
                        <h3 className="text-sm font-semibold text-[var(--text)] group-hover:text-brand-600 transition-colors truncate">
                          {city.label}
                        </h3>
                      </div>
                      <p className="text-xs text-[var(--muted)] mt-1 line-clamp-1">
                        {city.description}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-600">
                          {city.count} {city.count === 1 ? "buffet" : "buffets"}
                        </span>
                        {city.verifiedCount > 0 && (
                          <span className="text-[11px] text-[var(--muted)]">
                            {city.verifiedCount} verified
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight
                      size={15}
                      className="text-[var(--muted)] mt-1 flex-shrink-0 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all"
                    />
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
