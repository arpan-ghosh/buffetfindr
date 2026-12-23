"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import {
  CARD, DailyBars, Empty, ErrorNote, FIELD, Loading, PeriodPicker, Pills, SMALL_BUTTON, adminCall, errorText, useAdminData, type Days,
} from "./admin-ui";

interface Voted {
  place_id: string; name: string | null; address: string | null; state: string | null; buffet_score: number | null;
  buffet_schedule: string | null; is_buffet: boolean | null; verified: boolean | null;
  up_votes: number; down_votes: number; up_recent: number; down_recent: number; last_vote_at: string;
}
interface Feedback { restaurants: Voted[]; daily: { day: string; up: number; down: number }[] }

const SORTS = {
  disputed: "Most “No buffet” votes",
  accuracy: "Lowest “Yes” share (3+ votes)",
  votes: "Most votes",
  recent: "Latest vote",
} as const;
type Sort = keyof typeof SORTS;
type Filter = "all" | "down" | "split" | "up";
const ENOUGH = 3; // below this a percentage says very little
const PAGE = 40;

const votes = (r: Voted) => r.up_votes + r.down_votes;
const share = (r: Voted) => r.up_votes / votes(r);
const COMPARE: Record<Sort, (a: Voted, b: Voted) => number> = {
  disputed: (a, b) => b.down_votes - a.down_votes || share(a) - share(b),
  accuracy: (a, b) => Number(votes(b) >= ENOUGH) - Number(votes(a) >= ENOUGH) || share(a) - share(b) || votes(b) - votes(a),
  votes: (a, b) => votes(b) - votes(a),
  recent: (a, b) => b.last_vote_at.localeCompare(a.last_vote_at),
};
const KEEP: Record<Filter, (r: Voted) => boolean> = {
  all: () => true,
  down: r => r.down_votes > 0,
  split: r => r.down_votes > 0 && r.up_votes > 0,
  up: r => r.down_votes === 0,
};

export function AdminFeedback({ days, onDays, onSignedOut, onOpenListing, refreshKey }: {
  days: Days; onDays: (d: Days) => void; onSignedOut: () => void; onOpenListing: (placeId: string) => void; refreshKey: number;
}) {
  const { data, error, reload } = useAdminData<Feedback>(`/api/admin/feedback?days=${days}`, onSignedOut, refreshKey);
  const [sort, setSort] = useState<Sort>("disputed");
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.restaurants ?? [])
      .filter(r => KEEP[filter](r) && (!q || `${r.name} ${r.address}`.toLowerCase().includes(q)))
      .sort(COMPARE[sort]);
  }, [data, sort, filter, query]);

  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Loading />;

  const act = async (r: Voted, action: string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusyId(r.place_id);
    setActionError(null);
    try {
      const res = await adminCall<{ warning?: string }>("/api/admin", onSignedOut, {
        method: "PATCH", body: JSON.stringify({ kind: "restaurant", place_id: r.place_id, action }),
      });
      if (res.warning) setActionError(res.warning);
      reload();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setBusyId(null);
    }
  };

  const up = data.daily.reduce((n, d) => n + d.up, 0);
  const down = data.daily.reduce((n, d) => n + d.down, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          {up + down === 0 ? `No votes in the last ${days} days.` : (
            <>In the last {days} days, <strong>{up} of {up + down}</strong> votes said the buffet info was right ({Math.round((up / (up + down)) * 100)}%).</>
          )}
        </p>
        <PeriodPicker value={days} onChange={onDays} />
      </div>
      <DailyBars
        title="Votes per day" days={data.daily.map(d => d.day)}
        series={[
          { label: "Yes", color: "#1D6FB8", values: data.daily.map(d => d.up) },
          { label: "No buffet", color: "#C94A1F", values: data.daily.map(d => d.down) },
        ]}
      />
      <p className="text-xs leading-relaxed text-[#6F5140]">
        Votes are anonymous. Since Dec 22, 2026, changing or undoing a vote replaces it; before that, each tap added another one, so older totals run high. Votes from browsers signed in here aren’t counted. Treat them as a hint, not
        proof, especially when there are only a few. Totals below are for all time.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Pills
          label="Filter" value={filter} onChange={f => { setFilter(f); setLimit(PAGE); }}
          options={[{ value: "all", label: "All" }, { value: "down", label: "Any “No”" }, { value: "split", label: "Mixed" }, { value: "up", label: "Only “Yes”" }]}
        />
        <select aria-label="Sort by" value={sort} onChange={e => setSort(e.target.value as Sort)} className={FIELD}>
          {(Object.keys(SORTS) as Sort[]).map(s => <option key={s} value={s}>{SORTS[s]}</option>)}
        </select>
        <input type="search" aria-label="Find a restaurant" placeholder="Name or city" value={query} onChange={e => setQuery(e.target.value)} className={`${FIELD} flex-1 basis-40`} />
      </div>
      <ErrorNote>{actionError ?? error}</ErrorNote>

      {rows.length === 0 && <Empty>{data.restaurants.length ? "No restaurants match." : "Nobody has voted yet. Votes come from “Is this buffet info accurate?” on each restaurant."}</Empty>}
      {rows.slice(0, limit).map(r => {
        const total = votes(r);
        const busy = busyId === r.place_id;
        return (
          <article key={r.place_id} className={`${CARD} flex flex-col gap-3`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 basis-52">
                <h2 className="text-sm font-bold">
                  {r.is_buffet ? <Link href={`/restaurant/${r.place_id}`} className="hover:text-brand-600 hover:underline">{r.name}</Link> : r.name ?? "Restaurant no longer in the database"}
                </h2>
                <p className="text-xs text-[#6F5140]">{r.address}</p>
                <p className="mt-1 text-xs text-[#6F5140]">
                  {[
                    r.name && !r.is_buffet && "Not listed as a buffet",
                    r.buffet_schedule === "DISCONTINUED" && "Marked discontinued",
                    r.verified && "Verified",
                    `Last vote ${new Date(r.last_vote_at).toLocaleDateString("en-US", { dateStyle: "medium" })}`,
                  ].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="w-full text-xs sm:w-auto sm:text-right">
                <p className="text-base font-bold tabular-nums">{r.up_votes} yes, {r.down_votes} no</p>
                <p className="text-[#6F5140]">{total >= ENOUGH ? `${Math.round(share(r) * 100)}% said yes` : "Too few votes for a rate"}</p>
                <p className="text-[#6F5140]">Last {days} days: {r.up_recent} yes, {r.down_recent} no</p>
              </div>
            </div>
            {r.name && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => onOpenListing(r.place_id)} className={SMALL_BUTTON}>Edit listing</button>
                <button type="button" disabled={busy} onClick={() => void act(r, "verify_buffet")} className={`${SMALL_BUTTON} !text-green-800`}><ShieldCheck size={13} aria-hidden="true" /> Verify buffet</button>
                <button type="button" disabled={busy} onClick={() => void act(r, "mark_discontinued", `Mark the buffet at ${r.name} as discontinued?`)} className={`${SMALL_BUTTON} !text-amber-900`}>Mark discontinued</button>
                <button type="button" disabled={busy} onClick={() => void act(r, "remove_buffet", `Take ${r.name} off the buffet list?`)} className={`${SMALL_BUTTON} !text-red-700`}>Remove from buffets</button>
                {r.down_votes > 0 && (
                  <button type="button" disabled={busy} onClick={() => void act(r, "clear_downvotes", `Delete all “No buffet” votes for ${r.name}? This can't be undone.`)} className={SMALL_BUTTON}>Clear “No” votes</button>
                )}
              </div>
            )}
          </article>
        );
      })}
      {rows.length > limit && <button type="button" onClick={() => setLimit(l => l + PAGE)} className={`${SMALL_BUTTON} self-center`}>Show more ({rows.length - limit} left)</button>}
    </div>
  );
}
