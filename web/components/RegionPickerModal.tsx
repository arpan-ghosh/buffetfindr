"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Globe2, Loader2, MapPin, Navigation, Search, X } from "lucide-react";
import { REGION_DEFS, REGION_KEYS } from "@/lib/regions";
import { REGION_GROUPS, REGION_META, type RegionGroup } from "@/lib/region-meta";
import { cn } from "@/lib/utils";
import { useTrackSearch } from "@/lib/analytics";

export interface RegionPickerModalProps {
  open: boolean;
  /** Currently selected region key ("all" or a key in REGION_DEFS). */
  selected: string;
  /** True while the "Near Me" view is active. */
  nearMe?: boolean;
  /** True while device location is being resolved. */
  locating?: boolean;
  onSelect: (regionKey: string) => void;
  onNearMe?: () => void;
  onClose: () => void;
}

interface RegionItem {
  key: string;
  label: string;
  description: string;
  group: RegionGroup;
  states: string[];
}

const META_ORDER = new Map(Object.keys(REGION_META).map((k, i) => [k, i]));

const ALL_REGIONS: RegionItem[] = REGION_KEYS
  .filter((key) => key in REGION_META)
  .sort((a, b) => (META_ORDER.get(a) ?? 999) - (META_ORDER.get(b) ?? 999))
  .map((key) => {
    const meta = REGION_META[key];
    const desc = meta.description.charAt(0).toUpperCase() + meta.description.slice(1);
    return {
      key,
      label: meta.label,
      description: desc,
      group: meta.group,
      states: REGION_DEFS[key].states,
    };
  });

export function RegionPickerModal({
  open,
  selected,
  nearMe = false,
  locating = false,
  onSelect,
  onNearMe,
  onClose,
}: RegionPickerModalProps) {
  const [mounted, setMounted] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Escape key to close + focus search input on open
  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 60);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, onClose]);

  const trimmed = query.trim();
  const searching = trimmed.length > 0;

  const groupedSections = useMemo(() => {
    const q = trimmed.toLowerCase();
    const matches = (r: RegionItem) => {
      if (!q) return true;
      if (r.label.toLowerCase().includes(q)) return true;
      if (r.description.toLowerCase().includes(q)) return true;
      if (r.key.toLowerCase().includes(q)) return true;
      if (r.states.some((st) => st.toLowerCase() === q)) return true;
      return false;
    };

    return REGION_GROUPS.map((group) => ({
      group,
      items: ALL_REGIONS.filter((r) => r.group === group && matches(r)),
    })).filter((s) => s.items.length > 0);
  }, [trimmed]);

  // A city nobody can find here is a city we don't cover yet.
  useTrackSearch(query, groupedSections.reduce((n, s) => n + s.items.length, 0), "region_picker");

  const handleClose = () => {
    setQuery("");
    onClose();
  };

  const handlePick = (key: string) => {
    setQuery("");
    onSelect(key);
    onClose();
  };

  const handleNearMe = () => {
    if (!onNearMe) return;
    setQuery("");
    onNearMe();
  };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose a region"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-sm"
          />

          {/* Dialog panel */}
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", damping: 28, stiffness: 340 }}
            className="relative z-10 flex w-full max-w-lg max-h-[85dvh] sm:max-h-[80dvh] flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[var(--bg)] shadow-2xl border border-[var(--border)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <div>
                <h2 className="text-lg font-bold text-[var(--text)] leading-tight">
                  Choose a region
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Browse Indian buffets across {REGION_KEYS.length} US, Canada, UK &amp; Singapore metros
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close region picker"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:border-brand-400/50 transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            {/* Search bar */}
            <div className="px-5 pb-3">
              <div className="relative">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]"
                />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Search ${REGION_KEYS.length} metros, cities, or countries...`}
                  className="w-full rounded-xl bg-white border border-[var(--border)] pl-9 pr-9 py-2.5 text-sm text-[var(--text)] outline-none focus:ring-2 focus:ring-brand-500/25 focus:border-brand-400 transition-all placeholder:text-[var(--muted)]"
                />
                {searching && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--border)]/70 text-[var(--muted)] hover:text-[var(--text)] transition-colors"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable region list */}
            <div className="flex-1 overflow-y-auto px-5 pb-6 space-y-4">
              {/* Top quick options (shown when search is empty) */}
              {!searching && (
                <div className="overflow-hidden rounded-2xl bg-white border border-[var(--border)] divide-y divide-[var(--border)]/70 shadow-sm">
                  {onNearMe && (
                    <button
                      type="button"
                      onClick={handleNearMe}
                      disabled={locating}
                      className={cn(
                        "flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors",
                        nearMe ? "bg-brand-50/70" : "hover:bg-brand-50/40"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-colors",
                          nearMe
                            ? "bg-brand-500 text-white"
                            : "bg-brand-50 text-brand-500"
                        )}
                      >
                        <Navigation size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block text-sm font-semibold",
                            nearMe ? "text-brand-500" : "text-[var(--text)]"
                          )}
                        >
                          Near Me
                        </span>
                        <span className="block truncate text-xs text-[var(--muted)]">
                          {locating
                            ? "Finding your location…"
                            : "Closest buffets to your current location"}
                        </span>
                      </span>
                      {locating ? (
                        <Loader2 size={18} className="flex-shrink-0 animate-spin text-brand-500" />
                      ) : nearMe ? (
                        <Check size={18} className="flex-shrink-0 text-brand-500" />
                      ) : null}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handlePick("all")}
                    className={cn(
                      "flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors",
                      !nearMe && selected === "all"
                        ? "bg-brand-50/70"
                        : "hover:bg-brand-50/40"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-colors",
                        !nearMe && selected === "all"
                          ? "bg-brand-500 text-white"
                          : "bg-brand-50 text-brand-500"
                      )}
                    >
                      <Globe2 size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block text-sm font-semibold",
                          !nearMe && selected === "all"
                            ? "text-brand-500"
                            : "text-[var(--text)]"
                        )}
                      >
                        All Regions
                      </span>
                      <span className="block truncate text-xs text-[var(--muted)]">
                        {REGION_KEYS.length} US, Canada, UK &amp; Singapore metro areas
                      </span>
                    </span>
                    {!nearMe && selected === "all" && (
                      <Check size={18} className="flex-shrink-0 text-brand-500" />
                    )}
                  </button>
                </div>
              )}

              {/* Grouped sections */}
              {groupedSections.length > 0 ? (
                groupedSections.map(({ group, items }) => (
                  <section key={group}>
                    <div className="mb-1.5 flex items-center justify-between px-1">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted)]">
                        {group}
                      </h3>
                      <span className="text-[11px] font-medium text-[var(--muted)]/80">
                        {items.length}
                      </span>
                    </div>
                    <div className="overflow-hidden rounded-2xl bg-white border border-[var(--border)] divide-y divide-[var(--border)]/60 shadow-sm">
                      {items.map((item) => {
                        const active = !nearMe && selected === item.key;
                        return (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handlePick(item.key)}
                            className={cn(
                              "flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors",
                              active ? "bg-brand-50/75" : "hover:bg-brand-50/40"
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full transition-colors",
                                active
                                  ? "bg-brand-500 text-white"
                                  : "bg-brand-50 text-brand-500"
                              )}
                            >
                              <MapPin size={15} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span
                                  className={cn(
                                    "truncate text-sm font-semibold",
                                    active ? "text-brand-500" : "text-[var(--text)]"
                                  )}
                                >
                                  {item.label}
                                </span>
                                <span className="flex-shrink-0 rounded-md bg-[var(--bg)] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[var(--muted)] border border-[var(--border)]/80">
                                  {item.states.join(" · ")}
                                </span>
                              </span>
                              <span className="block truncate text-xs text-[var(--muted)] mt-0.5">
                                {item.description}
                              </span>
                            </span>
                            {active && (
                              <Check size={18} className="flex-shrink-0 text-brand-500" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))
              ) : (
                <div className="rounded-2xl bg-white border border-[var(--border)] px-6 py-10 text-center">
                  <p className="text-sm font-semibold text-[var(--text)]">
                    No region matches &ldquo;{trimmed}&rdquo;
                  </p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    Try searching a metro area, city name, or two-letter state code (like TX or CA).
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
