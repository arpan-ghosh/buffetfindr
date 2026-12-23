"use client";

import { useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import type { RestaurantSummary } from "@/lib/types";
import { shortLocation } from "@/lib/utils";
import { patternLabel } from "./when";

const MAX = 6;

/** "Are we listed?" for owners. Searches only when asked: each search reads every metro. */
export function OwnerLookup() {
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ asked: string; list: RestaurantSummary[] | null; failed?: boolean }>({ asked: "", list: null });
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const asked = q.trim();
    if (asked.length < 3) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/restaurants?state=all&min_score=30&fields=lite&search=${encodeURIComponent(asked)}`);
      if (!res.ok) throw new Error();
      setState({ asked, list: (await res.json()).restaurants ?? [] });
    } catch {
      setState({ asked, list: null, failed: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bf-lookup">
      <form onSubmit={submit}>
        <label className="bf-filter"><Search size={20} aria-hidden="true" /><span className="bf-sr">Your restaurant’s name</span>
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Your restaurant’s name" minLength={3} required /></label>
        <button type="submit" className="bf-btn is-main" disabled={busy}>{busy ? "Looking…" : "Check my listing"}</button>
      </form>
      <div aria-live="polite">
        {state.failed && <p className="bf-error">The search didn’t work. Please try again.</p>}
        {state.list && !state.list.length && <p>We don’t list a buffet matching “{state.asked}”. Send us its details below and we’ll look into adding it.</p>}
        {!!state.list?.length && (
          <>
            <ul>
              {state.list.slice(0, MAX).map(r => (
                <li key={r.place_id}><Link href={`/v2/restaurant/${r.place_id}`}><b>{r.name}</b><span>{shortLocation(r.address, r.state)}</span><em>{patternLabel(r) ? `Buffet: ${patternLabel(r)}` : "Buffet days unknown"}</em></Link></li>
              ))}
            </ul>
            {state.list.length > MAX && <p>And {state.list.length - MAX} more. <Link href={`/v2?find=${encodeURIComponent(state.asked)}`}>See them all</Link></p>}
          </>
        )}
      </div>
    </div>
  );
}
