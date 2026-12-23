"use client";

import { useState } from "react";
import { REGION_META } from "@/lib/region-meta";
import { MAX_PER_REGION, SPONSOR_DAYS } from "@/lib/sponsored";
import { CARD, ErrorNote, SMALL_BUTTON, adminCall, errorText, useAdminData } from "./admin-ui";

interface Spot {
  id: number; place_id: string; region: string; starts_at: string; ends_at: string; running: boolean;
  name: string | null; address: string | null; views: number; clicks: number;
}

const date = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const daysLeft = (iso: string) => Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000));

/** With `placeId`: that restaurant's spot, and the button to start one. Without: every spot. */
export function AdminSponsored({ placeId, onOpen, onSignedOut }: {
  placeId?: string; onOpen?: (placeId: string) => void; onSignedOut: () => void;
}) {
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<number | "start" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { data, error } = useAdminData<{ spots: Spot[] }>("/api/admin/sponsorships", onSignedOut, version);

  const send = async (method: "POST" | "PATCH", body: object, done: string) => {
    setBusy(true);
    setNote(null);
    try {
      const res = await adminCall<{ warning?: string }>("/api/admin/sponsorships", onSignedOut, {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      setNote(res.warning ?? done);
    } catch (err) {
      setNote(errorText(err));
    } finally {
      setBusy(false);
      setAsk(null);
      setVersion(v => v + 1);
    }
  };

  const spots = (data?.spots ?? []).filter(s => !placeId || s.place_id === placeId);
  const running = spots.some(s => s.running);
  if (!placeId && !spots.length && !error) return null;

  return (
    <section className={`${CARD} flex flex-col gap-3`}>
      <div>
        <h3 className="text-sm font-bold">Sponsored spots</h3>
        <p className="mt-0.5 text-xs leading-relaxed text-[#6F5140]">
          Top of the metro&rsquo;s list on the website, labeled &ldquo;Sponsored&rdquo;, up to {MAX_PER_REGION} per metro.
          Ends by itself after {SPONSOR_DAYS} days. Not in the iPhone app.
        </p>
      </div>
      <ErrorNote>{error}</ErrorNote>
      {note && <p role="status" className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{note}</p>}

      {spots.map(s => (
        <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs">
          <div className="min-w-0">
            {onOpen && (
              <button type="button" onClick={() => onOpen(s.place_id)} className="text-left text-sm font-semibold text-brand-600 underline">
                {s.name ?? "Unknown restaurant"}
              </button>
            )}
            <p>{REGION_META[s.region]?.label ?? s.region} · {date(s.starts_at)} to {date(s.ends_at)} · {s.running ? `${daysLeft(s.ends_at)} days left` : "Ended"}</p>
            <p className="text-[#6F5140]">On its start to end days: {s.views} listing views, {s.clicks} clicks to call, directions or website</p>
          </div>
          {s.running && (ask === s.id ? (
            <span className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => send("PATCH", { id: s.id }, "Ended. It's no longer at the top.")} className={SMALL_BUTTON}>Yes, end it</button>
              <button type="button" onClick={() => setAsk(null)} className={SMALL_BUTTON}>Keep it</button>
            </span>
          ) : <button type="button" onClick={() => setAsk(s.id)} className={SMALL_BUTTON}>End now</button>)}
        </div>
      ))}

      {placeId && data && !running && (ask === "start" ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span>The restaurant agreed to this?</span>
          <button type="button" disabled={busy} onClick={() => send("POST", { place_id: placeId }, `Started. It's at the top for ${SPONSOR_DAYS} days.`)} className={SMALL_BUTTON}>Yes, start it</button>
          <button type="button" onClick={() => setAsk(null)} className={SMALL_BUTTON}>Cancel</button>
        </div>
      ) : <button type="button" onClick={() => setAsk("start")} className={`${SMALL_BUTTON} self-start`}>Start free {SPONSOR_DAYS}-day spot</button>)}
    </section>
  );
}
