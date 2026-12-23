"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ExternalLink, Lock, LockOpen, Search } from "lucide-react";
import { WEEKDAYS, formatDays, scheduleFromDays } from "@/lib/buffet-days";
import { sameValue, type EditableField } from "@/lib/corrections";
import { AdminSponsored } from "./AdminSponsored";

interface ListingSummary {
  place_id: string;
  name: string;
  address: string | null;
  is_buffet: boolean | null;
  buffet_schedule: string | null;
  owner_confirmed_at: string | null;
  owner_locked: string[];
}

interface Listing extends ListingSummary {
  phone: string | null;
  website: string | null;
  buffet_score: number | null;
  buffet_days: string[] | null;
  buffet_hours: string | null;
  hours: string[] | null;
}

interface LogEntry {
  id: number;
  old_values: Record<string, unknown>;
  new_values: Record<string, unknown>;
  buffet_price: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  source: string | null;
  notes: string | null;
  created_at: string;
}

const SCHEDULE_LABELS: Record<string, string> = {
  BOTH: "Daily",
  WEEKEND_ONLY: "Weekend only",
  WEEKDAY_ONLY: "Weekday only",
  DISCONTINUED: "Discontinued",
  UNKNOWN: "No badge (unknown)",
};

const SOURCE_LABELS: Record<string, string> = {
  phone: "Phone call", email: "Email", in_person: "In person", website: "Their website", other: "Other",
};

// text-base on phones: iOS zooms the page into smaller inputs.
const INPUT =
  "w-full min-w-0 rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-base sm:text-sm outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400 disabled:bg-gray-100";
const CARD = "rounded-2xl bg-white border border-[var(--border)] p-4";

async function call(path: string, onSignedOut: () => void, init?: RequestInit) {
  const res = await fetch(path, { cache: "no-store", ...init });
  if (res.status === 401) onSignedOut();
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
}

const message = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong.");

/** What to show first when another tab links here. */
export interface ListingTarget { placeId?: string; query?: string }

export function AdminListings({ target, onSignedOut }: { target: ListingTarget; onSignedOut: () => void }) {
  const [query, setQuery] = useState(target.query ?? "");
  const [results, setResults] = useState<{ listings: ListingSummary[]; more: boolean } | null>(null);
  const [open, setOpen] = useState<{ listing: Listing; history: LogEntry[] } | null>(null);
  const [version, setVersion] = useState(0); // remounts the form with fresh values
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; warn: boolean } | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try { await work(); } catch (err) { setError(message(err)); } finally { setBusy(false); }
  };

  const search = async () =>
    setResults(await call(`/api/admin/listings?q=${encodeURIComponent(query.trim())}`, onSignedOut));

  const load = async (placeId: string) => {
    setOpen(await call(`/api/admin/listings?place_id=${encodeURIComponent(placeId)}`, onSignedOut));
    setVersion(v => v + 1);
  };

  // Once per visit from another tab: the parent remounts this component for each new target.
  useEffect(() => {
    if (target.placeId) void run(() => load(target.placeId!));
    else if (target.query && target.query.trim().length >= 2) void run(search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = (body: Record<string, unknown>) => run(async () => {
    const placeId = open!.listing.place_id;
    const data = await call("/api/admin", onSignedOut, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "restaurant", action: "edit_restaurant", place_id: placeId, ...body }),
    });
    setNotice(
      data.warning ? { text: data.warning, warn: true }
      : data.changed.length ? { text: "Saved. The site shows it now.", warn: false }
      : { text: "Saved to the private log. Nothing on the site changed.", warn: false },
    );
    await load(placeId);
    window.scrollTo({ top: 0 });
  });

  const banners = (
    <>
      {error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice && (
        <p role="status" className={`rounded-xl border px-4 py-3 text-sm ${notice.warn ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-green-50 border-green-200 text-green-800"}`}>
          {notice.text}
        </p>
      )}
    </>
  );

  if (open) {
    return (
      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={() => { setOpen(null); setError(null); setNotice(null); if (results) void run(search); }}
          className="self-start inline-flex items-center gap-1 text-sm font-semibold text-brand-600"
        >
          <ChevronLeft size={16} /> Back to search
        </button>
        {banners}
        <AdminSponsored placeId={open.listing.place_id} onSignedOut={onSignedOut} />
        <EditForm key={version} listing={open.listing} busy={busy} onSave={save} footer={error && banners} />
        <History entries={open.history} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={e => { e.preventDefault(); void run(search); }} className="flex gap-2">
        <input
          type="search" value={query} onChange={e => setQuery(e.target.value)} minLength={2} required
          placeholder="Name, city or place ID" aria-label="Search listings" className={INPUT}
        />
        <button disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60">
          <Search size={15} /> Search
        </button>
      </form>
      {banners}
      {!results && <AdminSponsored onOpen={id => void run(() => load(id))} onSignedOut={onSignedOut} />}
      {results?.listings.length === 0 && (
        <p className={`${CARD} text-center text-sm text-[var(--muted)]`}>No restaurants match.</p>
      )}
      {results?.listings.map(r => (
        <button
          key={r.place_id} type="button" disabled={busy}
          onClick={() => run(() => load(r.place_id))}
          className={`${CARD} text-left hover:border-brand-300 disabled:opacity-60`}
        >
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[var(--text)]">{r.name}</span>
            {!r.is_buffet && <Tag className="bg-gray-100 text-gray-600">Not listed as a buffet</Tag>}
            {r.buffet_schedule && <Tag className="bg-amber-50 text-amber-800">{SCHEDULE_LABELS[r.buffet_schedule] ?? r.buffet_schedule}</Tag>}
            {r.owner_confirmed_at && <Tag className="bg-green-100 text-green-800">Owner confirmed</Tag>}
            {r.owner_locked.length > 0 && <Tag className="bg-brand-50 text-brand-600">{r.owner_locked.length} locked</Tag>}
          </span>
          <span className="mt-0.5 block text-xs text-[var(--muted)]">{r.address}</span>
        </button>
      ))}
      {results?.more && <p className="text-center text-xs text-[var(--muted)]">More restaurants match. Add a city to narrow it down.</p>}
    </div>
  );
}

function Tag({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${className}`}>{children}</span>;
}

// ── Edit form ─────────────────────────────────────────────────────────────────

const dayText = (listing: Listing) =>
  WEEKDAYS.map(d => listing.hours?.find(h => h.startsWith(`${d}:`))?.slice(d.length + 1).trim() ?? "");

function EditForm({ listing, busy, onSave, footer }: {
  listing: Listing;
  busy: boolean;
  onSave: (body: Record<string, unknown>) => void;
  footer: React.ReactNode;
}) {
  const [name, setName] = useState(listing.name);
  const [address, setAddress] = useState(listing.address ?? "");
  const [phone, setPhone] = useState(listing.phone ?? "");
  const [website, setWebsite] = useState(listing.website ?? "");
  const [isBuffet, setIsBuffet] = useState(listing.is_buffet === true);
  const [days, setDays] = useState<string[]>(listing.buffet_days ?? []);
  const [buffetHours, setBuffetHours] = useState(listing.buffet_hours ?? "");
  /** "auto": worked out from the days when they change, otherwise left alone. */
  const [schedule, setSchedule] = useState("auto");
  const [hours, setHours] = useState(() => dayText(listing));
  const [confirmed, setConfirmed] = useState(false);
  const [withdraw, setWithdraw] = useState(false);
  const [locks, setLocks] = useState<string[]>(listing.owner_locked);
  const [priv, setPriv] = useState({ buffet_price: "", contact_name: "", contact_email: "", contact_phone: "", source: "", notes: "" });

  const discontinued = schedule === "DISCONTINUED";
  const sortedDays = WEEKDAYS.filter(d => days.includes(d));

  // Only what was edited is sent, so untouched fields stay unlocked.
  const changes: Partial<Record<EditableField, unknown>> = {};
  if (name.trim() !== listing.name) changes.name = name;
  if (address.trim() !== (listing.address ?? "")) changes.address = address;
  if (phone.trim() !== (listing.phone ?? "")) changes.phone = phone;
  if (website.trim() !== (listing.website ?? "")) {
    const w = website.trim();
    changes.website = w && !/^[a-z][a-z\d+.-]*:/i.test(w) ? `https://${w}` : w;
  }
  if (isBuffet !== (listing.is_buffet === true)) changes.is_buffet = isBuffet;
  if (!discontinued && !sameValue(sortedDays, listing.buffet_days ?? [])) changes.buffet_days = sortedDays;
  if (!discontinued && buffetHours.trim() !== (listing.buffet_hours ?? "")) changes.buffet_hours = buffetHours;
  if (schedule !== "auto") changes.buffet_schedule = schedule;
  if (!sameValue(hours.map(h => h.trim()), dayText(listing))) {
    changes.hours = hours.every(h => !h.trim()) ? null : WEEKDAYS.map((d, i) => `${d}: ${hours[i].trim()}`);
  }

  const willLock = (f: EditableField) =>
    f in changes
    || (f === "buffet_schedule" && sortedDays.length > 0 && "buffet_days" in changes)
    || (confirmed && (f === "buffet_schedule" || f === "buffet_days" || f === "buffet_hours" || f === "is_buffet"));
  const lock = locks.filter(f => !listing.owner_locked.includes(f));
  const unlock = listing.owner_locked.filter(f => !locks.includes(f) && !willLock(f as EditableField));
  const details = Object.fromEntries(Object.entries(priv).filter(([, v]) => v.trim()));
  const dirty = Object.keys(changes).length > 0 || lock.length > 0 || unlock.length > 0 || confirmed || withdraw
    || Object.keys(details).some(k => k !== "source");

  const lockProps = (field: EditableField) => ({
    locked: locks.includes(field) || willLock(field),
    pending: willLock(field),
    onToggle: () => setLocks(l => (l.includes(field) ? l.filter(f => f !== field) : [...l, field])),
  });
  const setP = (key: keyof typeof priv) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setPriv(p => ({ ...p, [key]: e.target.value }));

  const autoLabel =
    "buffet_days" in changes && sortedDays.length
      ? `From the days: ${SCHEDULE_LABELS[scheduleFromDays(sortedDays)]}`
      : `Keep: ${listing.buffet_schedule ? SCHEDULE_LABELS[listing.buffet_schedule] : "not set"}`;

  return (
    <form
      onSubmit={e => {
        e.preventDefault();
        onSave({
          changes, lock, unlock, private: details,
          ...(confirmed ? { confirmed: true } : withdraw ? { confirmed: false } : {}),
        });
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <h2 className="text-lg font-bold text-[var(--text)]">{listing.name}</h2>
        <p className="text-xs text-[var(--muted)]">
          {listing.is_buffet
            ? <Link href={`/restaurant/${listing.place_id}`} target="_blank" className="inline-flex items-center gap-1 text-brand-600 underline">View public page <ExternalLink size={11} /></Link>
            : "Hidden: not listed as a buffet"}
          {" "}· {listing.place_id}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
          Anything you change is locked, so new scrapes and the AI schedule check can&rsquo;t overwrite it.
          Tap a lock to lock or unlock a field yourself.
        </p>
      </div>

      <fieldset className={`${CARD} flex min-w-0 flex-col gap-4`}>
        <legend className="sr-only">Buffet</legend>
        <Field label="Listed as a buffet" {...lockProps("is_buffet")}>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isBuffet} onChange={e => setIsBuffet(e.target.checked)} className="h-5 w-5 accent-[#C94A1F]" />
            Show it on the site
          </label>
          {isBuffet && !listing.is_buffet && <Hint>Also marks it as a verified buffet.</Hint>}
        </Field>

        <Field label="Buffet days" {...lockProps("buffet_days")}>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map(d => {
              const on = !discontinued && days.includes(d);
              return (
                <button
                  key={d} type="button" aria-pressed={on} aria-label={d} disabled={discontinued}
                  onClick={() => setDays(ds => (ds.includes(d) ? ds.filter(x => x !== d) : [...ds, d]))}
                  className={`rounded-lg border py-2.5 text-xs font-semibold disabled:opacity-50 ${on ? "border-brand-500 bg-brand-500 text-white" : "border-[var(--border)] bg-white text-[var(--muted)]"}`}
                >
                  {d.slice(0, 3)}
                </button>
              );
            })}
          </div>
          {!discontinued && sortedDays.length > 0 && <Hint>{formatDays(sortedDays)}</Hint>}
        </Field>

        <Field label="Buffet hours" htmlFor="f-buffet-hours" {...lockProps("buffet_hours")}>
          <input id="f-buffet-hours" value={discontinued ? "" : buffetHours} disabled={discontinued} onChange={e => setBuffetHours(e.target.value)} maxLength={120} placeholder="11:30 AM – 3 PM" className={INPUT} />
          <Hint>Shown exactly as typed.</Hint>
        </Field>

        <Field label="Badge" htmlFor="f-schedule" {...lockProps("buffet_schedule")}>
          <select id="f-schedule" value={schedule} onChange={e => setSchedule(e.target.value)} className={INPUT}>
            <option value="auto">{autoLabel}</option>
            {Object.entries(SCHEDULE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {discontinued && <Hint>Clears the buffet days and hours.</Hint>}
        </Field>

        <div className="rounded-xl bg-green-50 p-3">
          <label className="flex items-start gap-2 text-sm font-medium text-[var(--text)]">
            <input type="checkbox" checked={confirmed} onChange={e => { setConfirmed(e.target.checked); setWithdraw(false); }} className="mt-0.5 h-5 w-5 flex-shrink-0 accent-green-700" />
            The restaurant confirmed these buffet days and hours
          </label>
          <Hint>
            {listing.owner_confirmed_at
              ? `Last confirmed ${new Date(listing.owner_confirmed_at).toLocaleDateString()}. Changing the days, hours or badge without this box removes that.`
              : "The exact days and hours appear on the site only when this is ticked."}
          </Hint>
          {listing.owner_confirmed_at && !confirmed && (
            <label className="mt-2 flex items-center gap-2 text-xs text-[var(--muted)]">
              <input type="checkbox" checked={withdraw} onChange={e => setWithdraw(e.target.checked)} className="h-4 w-4" />
              Remove &ldquo;Confirmed by the restaurant&rdquo;
            </label>
          )}
        </div>
      </fieldset>

      <fieldset className={`${CARD} flex min-w-0 flex-col gap-4`}>
        <legend className="sr-only">Restaurant details</legend>
        <Field label="Name" htmlFor="f-name" {...lockProps("name")}>
          <input id="f-name" value={name} onChange={e => setName(e.target.value)} required maxLength={150} className={INPUT} />
        </Field>
        <Field label="Address" htmlFor="f-address" {...lockProps("address")}>
          <input id="f-address" value={address} onChange={e => setAddress(e.target.value)} maxLength={300} className={INPUT} />
          <Hint>Keep the same form, commas included. The map pin doesn&rsquo;t move.</Hint>
        </Field>
        <Field label="Phone" htmlFor="f-phone" {...lockProps("phone")}>
          <input id="f-phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} maxLength={40} className={INPUT} />
        </Field>
        <Field label="Website" htmlFor="f-website" {...lockProps("website")}>
          <input id="f-website" inputMode="url" autoCapitalize="none" value={website} onChange={e => setWebsite(e.target.value)} maxLength={500} className={INPUT} />
        </Field>
        <Field label="Opening hours" {...lockProps("hours")}>
          <div className="flex flex-col gap-1.5">
            {WEEKDAYS.map((d, i) => (
              <label key={d} className="flex items-center gap-2 text-sm text-[var(--muted)]">
                <span className="w-9 flex-shrink-0">{d.slice(0, 3)}</span>
                <input value={hours[i]} aria-label={`${d} hours`} onChange={e => setHours(h => h.map((x, j) => (j === i ? e.target.value : x)))} maxLength={150} placeholder="Closed" className={INPUT} />
              </label>
            ))}
          </div>
          <Hint>Like &ldquo;11:30 AM – 2:30 PM, 5:00 PM – 9:00 PM&rdquo;, &ldquo;Closed&rdquo; or &ldquo;Open 24 hours&rdquo;.</Hint>
        </Field>
      </fieldset>

      <fieldset className="flex min-w-0 flex-col gap-3 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-4">
        <legend className="sr-only">Private details</legend>
        <div className="flex items-start gap-2 text-sm font-semibold text-amber-900">
          <Lock size={15} className="mt-0.5 flex-shrink-0" /> Private: kept on file, never shown on the site
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Private label="Buffet price"><input value={priv.buffet_price} onChange={setP("buffet_price")} maxLength={100} placeholder="$16.99 lunch" className={INPUT} /></Private>
          <Private label="How you heard">
            <select value={priv.source} onChange={setP("source")} className={INPUT}>
              <option value="">Choose…</option>
              {Object.entries(SOURCE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Private>
          <Private label="Contact name and role"><input value={priv.contact_name} onChange={setP("contact_name")} maxLength={120} autoComplete="off" className={INPUT} /></Private>
          <Private label="Contact phone"><input type="tel" value={priv.contact_phone} onChange={setP("contact_phone")} maxLength={40} autoComplete="off" className={INPUT} /></Private>
          <Private label="Contact email"><input type="email" value={priv.contact_email} onChange={setP("contact_email")} maxLength={200} autoComplete="off" className={INPUT} /></Private>
        </div>
        <Private label="Notes"><textarea value={priv.notes} onChange={setP("notes")} rows={3} maxLength={2000} className={INPUT} /></Private>
      </fieldset>

      {footer}
      <button disabled={busy || !dirty} className="rounded-xl bg-brand-500 py-3 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
        {busy ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-1 text-xs text-[var(--muted)]">{children}</p>;
}

function Private({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs font-semibold text-amber-900">{label}<span className="mt-1 block font-normal text-[var(--text)]">{children}</span></label>;
}

function Field({ label, htmlFor, locked, pending, onToggle, children }: {
  label: string;
  htmlFor?: string;
  locked: boolean;
  /** Being changed now, so it will be locked whatever the toggle says. */
  pending: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const Icon = locked ? Lock : LockOpen;
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs font-semibold text-[var(--text)]">{label}</label>
        <button
          type="button" onClick={onToggle} disabled={pending} aria-pressed={locked}
          aria-label={`${label}: ${locked ? "locked" : "not locked"}`}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${locked ? "bg-brand-50 text-brand-600" : "bg-gray-100 text-gray-500"}`}
        >
          <Icon size={11} /> {pending ? "Will lock" : locked ? "Locked" : "Not locked"}
        </button>
      </div>
      {children}
    </div>
  );
}

// ── Private log ───────────────────────────────────────────────────────────────

const show = (v: unknown) =>
  v === null || v === undefined ? "empty" : Array.isArray(v) ? v.join(", ") || "none" : String(v);

function History({ entries }: { entries: LogEntry[] }) {
  if (!entries.length) return null;
  return (
    <section className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900"><Lock size={15} /> Private log</h3>
      <ul className="mt-3 flex flex-col gap-4">
        {entries.map(e => (
          <li key={e.id} className="break-words text-xs leading-relaxed text-[var(--text)]">
            <p className="font-semibold">
              {new Date(e.created_at).toLocaleString()}{e.source ? ` · ${SOURCE_LABELS[e.source] ?? e.source}` : ""}
            </p>
            {([["Price", e.buffet_price], ["Contact", [e.contact_name, e.contact_phone, e.contact_email].filter(Boolean).join(" · ")], ["Notes", e.notes]] as const)
              .map(([label, v]) => v && <p key={label} className="whitespace-pre-wrap">{label}: {v}</p>)}
            {Object.keys(e.new_values).filter(k => k !== "hours_periods").map(k => (
              <p key={k} className="text-[var(--muted)]">{k}: {show(e.old_values[k])} → {show(e.new_values[k])}</p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
