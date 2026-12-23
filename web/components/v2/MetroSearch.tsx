"use client";

import { useId, useMemo, useState } from "react";
import { MapPin, Search, Utensils } from "lucide-react";
import { REGION_DEFS } from "@/lib/regions";
import { REGION_META } from "@/lib/region-meta";
import { useTrackSearch } from "@/lib/analytics";
import type { Metro } from "./ui";

const fold = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function matchMetros(metros: Metro[], query: string): Metro[] {
  const q = fold(query.trim());
  if (!q) return metros;
  const score = (m: Metro) => {
    const label = fold(m.label);
    if (label.startsWith(q)) return 3;
    if (label.includes(q) || m.key === q) return 2;
    if (REGION_DEFS[m.key]?.states.some(s => s.toLowerCase() === q)) return 2;
    return fold(REGION_META[m.key]?.description ?? "").includes(q) ? 1 : 0;
  };
  return metros.map(m => ({ m, s: score(m) })).filter(x => x.s).sort((a, b) => b.s - a.s || b.m.count - a.m.count).map(x => x.m);
}

/**
 * "City or restaurant": metros are matched as you type. A restaurant name is looked up across
 * every metro only when asked for, because each of those searches reads the whole database.
 */
export function MetroSearch({ metros, onMetro, onName, placeholder = "City, suburb or restaurant", label = "Find a city or restaurant" }: {
  metros: Metro[]; onMetro: (key: string) => void; onName: (q: string) => void; placeholder?: string; label?: string;
}) {
  const id = useId();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const text = q.trim();
  const hits = useMemo(() => (text ? matchMetros(metros, text).slice(0, 6) : []), [metros, text]);
  useTrackSearch(text, hits.length, "region_picker", false);

  const canName = text.length >= 3;
  const size = hits.length + (canName ? 1 : 0);
  const choose = (i: number) => {
    if (i < hits.length) onMetro(hits[i].key);
    else if (canName) onName(text);
    else return;
    setOpen(false);
    setQ("");
  };

  return (
    <div className="bf-search" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search size={20} aria-hidden="true" />
      <input
        type="text" role="combobox" aria-label={label} placeholder={placeholder} autoComplete="off" enterKeyHint="search"
        aria-expanded={open && size > 0} aria-controls={id} aria-autocomplete="list"
        aria-activedescendant={open && size ? `${id}-${active}` : undefined}
        value={q}
        onFocus={() => setOpen(true)}
        onChange={e => { setQ(e.target.value); setOpen(true); setActive(0); }}
        onKeyDown={e => {
          if (e.key === "ArrowDown" && size) { e.preventDefault(); setOpen(true); setActive(a => (a + 1) % size); }
          else if (e.key === "ArrowUp" && size) { e.preventDefault(); setActive(a => (a - 1 + size) % size); }
          else if (e.key === "Enter") { e.preventDefault(); choose(active); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && size > 0 && (
        <ul id={id} role="listbox" aria-label="Suggestions" className="bf-suggest">
          {hits.map((m, i) => (
            <li key={m.key} id={`${id}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onMouseDown={e => { e.preventDefault(); choose(i); }}>
              <MapPin size={18} aria-hidden="true" />
              <span><b>{m.label}</b><small>{REGION_META[m.key]?.description}</small></span>
              <em>{m.count}</em>
            </li>
          ))}
          {canName && (
            <li id={`${id}-${hits.length}`} role="option" aria-selected={active === hits.length} onMouseEnter={() => setActive(hits.length)} onMouseDown={e => { e.preventDefault(); choose(hits.length); }}>
              <Utensils size={18} aria-hidden="true" />
              <span><b>Restaurants matching “{text}”</b><small>Search names and addresses in every metro</small></span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

/** Every metro, grouped by part of the world. */
export function MetroIndex({ metros, onMetro, current }: { metros: Metro[]; onMetro: (key: string) => void; current?: string }) {
  const groups = useMemo(() => {
    const m = new Map<string, Metro[]>();
    for (const x of metros) m.set(x.group, [...(m.get(x.group) ?? []), x]);
    return [...m];
  }, [metros]);
  return (
    <div className="bf-index">
      {groups.map(([group, list]) => (
        <section key={group}>
          <h3>{group}</h3>
          <ul>
            {list.map(m => (
              <li key={m.key}>
                <button type="button" onClick={() => onMetro(m.key)} aria-current={current === m.key || undefined}>
                  <span>{m.label}</span><em>{m.count}</em>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
