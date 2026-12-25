"use client";

import { useState } from "react";
import { Mail, Search, Trash2 } from "lucide-react";
import { mailtoLink } from "@/lib/contact";
import type { ListingTarget } from "./AdminListings";
import { CARD, Empty, ErrorNote, FIELD, Loading, Pills, SMALL_BUTTON, adminCall, errorText, useAdminData } from "./admin-ui";

type Status = "new" | "in_progress" | "done" | "spam";
interface Message {
  id: string; restaurant: string; city: string; person: string | null; email: string; buffet: string | null;
  message: string | null; status: Status; email_status: string; admin_notes: string | null; created_at: string;
}
interface Inbox { messages: Message[]; counts: Partial<Record<Status, number>>; limit: number }
interface Match { place_id: string; name: string; address: string | null }

const LABELS: Record<Status, string> = { new: "New", in_progress: "In progress", done: "Done", spam: "Spam" };
const COLORS: Record<Status, string> = {
  new: "bg-brand-50 text-brand-600", in_progress: "bg-amber-100 text-amber-900",
  done: "bg-green-100 text-green-800", spam: "bg-gray-100 text-gray-700",
};

export function AdminInbox({ onSignedOut, onOpenListing, refreshKey }: {
  onSignedOut: () => void; onOpenListing: (target: ListingTarget) => void; refreshKey: number;
}) {
  const { data, error, reload } = useAdminData<Inbox>("/api/admin/messages", onSignedOut, refreshKey);
  const [filter, setFilter] = useState<Status | "open">("open");
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Loading />;

  const count = (s: Status) => data.counts[s] ?? 0;
  const all = Object.values(data.counts).reduce((a, b) => a + b, 0);
  const shown = data.messages.filter(m => (filter === "open" ? m.status === "new" || m.status === "in_progress" : m.status === filter));

  return (
    <div className="flex flex-col gap-4">
      <Pills
        label="Show" value={filter} onChange={setFilter}
        options={[
          { value: "open", label: `To do (${count("new") + count("in_progress")})` },
          ...(Object.keys(LABELS) as Status[]).map(s => ({ value: s, label: `${LABELS[s]} (${count(s)})` })),
        ]}
      />
      <ErrorNote>{error}</ErrorNote>
      {shown.length === 0 && (
        <Empty>
          {all === 0
            ? "No messages yet. When a restaurant sends the “Claim or correct my listing” form, it shows up here."
            : "No messages here."}
        </Empty>
      )}
      {shown.map(m => <MessageCard key={m.id} m={m} onSignedOut={onSignedOut} onOpenListing={onOpenListing} onChanged={reload} />)}
      {all > data.limit && <p className="text-center text-xs text-[#6F5140]">Showing {data.limit} of {all} messages, open ones first.</p>}
    </div>
  );
}

function MessageCard({ m, onSignedOut, onOpenListing, onChanged }: {
  m: Message; onSignedOut: () => void; onOpenListing: (target: ListingTarget) => void; onChanged: () => void;
}) {
  const [notes, setNotes] = useState(m.admin_notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<Match[] | null>(null);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await work(); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const update = (change: { status?: Status; admin_notes?: string }) => run(async () => {
    await adminCall("/api/admin/messages", onSignedOut, { method: "PATCH", body: JSON.stringify({ id: m.id, ...change }) });
    onChanged();
  });
  const remove = () => {
    if (!window.confirm(`Delete the message about ${m.restaurant} for good? This can't be undone.`)) return;
    void run(async () => {
      await adminCall("/api/admin/messages", onSignedOut, { method: "DELETE", body: JSON.stringify({ id: m.id }) });
      onChanged();
    });
  };
  const findListing = () => run(async () => {
    setMatches((await adminCall<{ matches: Match[] }>(`/api/admin/messages?match=${encodeURIComponent(m.id)}`, onSignedOut)).matches);
  });

  const quoted = [m.buffet && `Buffet: ${m.buffet}`, m.message].filter(Boolean).join("\n").split("\n").map(l => `> ${l}`);
  const reply = mailtoLink(encodeURIComponent(m.email).replace("%40", "@"), `Your BuffetFindr listing: ${m.restaurant}`,
    ["Hi,", "", "", "", "BuffetFindr", "", "You wrote:", ...quoted]);

  return (
    <article className={`${CARD} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="break-words text-sm font-bold">{m.restaurant}</h2>
          <p className="break-words text-xs text-[#6F5140]">{m.city} · {new Date(m.created_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</p>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${COLORS[m.status]}`}>{LABELS[m.status]}</span>
      </div>
      <dl className="flex flex-col gap-1.5 break-words rounded-xl bg-[var(--bg)] p-3 text-sm">
        <div><dt className="inline font-semibold">From: </dt><dd className="inline">{m.person ? `${m.person}, ` : ""}{m.email}</dd></div>
        {m.buffet && <div><dt className="inline font-semibold">Buffet: </dt><dd className="inline">{m.buffet}</dd></div>}
        {m.message && <div><dt className="font-semibold">Message</dt><dd className="whitespace-pre-wrap">{m.message}</dd></div>}
      </dl>
      <p className="text-xs text-[#6F5140]">Anyone can send this form, so check that the sender really speaks for the restaurant before changing its listing.</p>

      <div className="flex flex-wrap gap-2">
        <a href={reply} className={`${SMALL_BUTTON} !border-brand-500 !bg-brand-500 !text-white hover:!bg-brand-600`}><Mail size={13} aria-hidden="true" /> Reply by email</a>
        <button type="button" disabled={busy} onClick={findListing} className={SMALL_BUTTON}><Search size={13} aria-hidden="true" /> Find the listing</button>
        <button type="button" disabled={busy} onClick={remove} className={`${SMALL_BUTTON} ml-auto !text-red-700`}><Trash2 size={13} aria-hidden="true" /> Delete</button>
      </div>
      {matches && (
        <div className="flex flex-col gap-2 rounded-xl border border-[var(--border)] p-3 text-sm">
          <p className="text-xs font-semibold">{matches.length ? "Possible matches (check the address):" : "No close match by name and city."}</p>
          {matches.map(x => (
            <button key={x.place_id} type="button" onClick={() => onOpenListing({ placeId: x.place_id })} className="min-h-9 text-left">
              <span className="font-semibold text-brand-600 underline">{x.name}</span> <span className="text-xs text-[#6F5140]">{x.address}</span>
            </button>
          ))}
          <button type="button" onClick={() => onOpenListing({ query: m.restaurant })} className="min-h-9 text-left text-xs font-semibold text-brand-600 underline">
            Search Listings for “{m.restaurant}”
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-xs font-semibold">
          Status
          <select value={m.status} disabled={busy} onChange={e => void update({ status: e.target.value as Status })} className={FIELD}>
            {(Object.keys(LABELS) as Status[]).map(s => <option key={s} value={s}>{LABELS[s]}</option>)}
          </select>
        </label>
        {m.email_status === "failed" && <span className="text-xs text-amber-800">The email copy to support failed.</span>}
      </div>
      <label className="text-xs font-semibold">
        Private notes
        <textarea rows={2} maxLength={5000} value={notes} onChange={e => setNotes(e.target.value)} className={`${FIELD} mt-1 w-full font-normal`} />
      </label>
      {notes !== (m.admin_notes ?? "") && (
        <button type="button" disabled={busy} onClick={() => void update({ admin_notes: notes })} className={`${SMALL_BUTTON} self-start`}>Save notes</button>
      )}
      <ErrorNote>{error}</ErrorNote>
    </article>
  );
}
