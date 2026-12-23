"use client";

import { useCallback, useEffect, useState } from "react";

// Pieces shared by the admin tabs.

export const CARD = "rounded-2xl bg-white border border-[var(--border)] p-4";
// text-base on phones: iOS zooms the page into smaller inputs.
export const FIELD =
  "min-w-0 rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-base sm:text-sm outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400";
export const SMALL_BUTTON =
  "inline-flex min-h-9 items-center gap-1 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-gray-50 disabled:opacity-50";

export async function adminCall<T>(path: string, onSignedOut: () => void, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    cache: "no-store",
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (res.status === 401) onSignedOut();
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `Something went wrong (${res.status}).`);
  return data as T;
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong.");

/** Loads `path` and again whenever it or `refreshKey` changes. Older answers never replace newer ones. */
export function useAdminData<T>(path: string, onSignedOut: () => void, refreshKey: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion(v => v + 1), []);

  useEffect(() => {
    let current = true;
    adminCall<T>(path, onSignedOut)
      .then(d => { if (current) { setData(d); setError(null); } })
      .catch(err => { if (current) setError(errorText(err)); });
    return () => { current = false; };
  }, [path, onSignedOut, refreshKey, version]);

  return { data, error, reload };
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{children}</p>;
}

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className={`${CARD} px-6 py-8 text-center text-sm text-[var(--muted)]`}>{children}</p>
);

export const Loading = () => <p role="status" className="py-10 text-center text-sm text-[var(--muted)]">Loading…</p>;

export function Pills<T extends string | number>({ label, options, value, onChange }: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(o => (
        <button
          key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={`min-h-9 rounded-full px-3 py-1 text-xs font-semibold ${
            value === o.value
              ? "bg-[var(--text)] text-white"
              : "bg-white border border-[var(--border)] text-[#6F5140] hover:border-gray-400"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export type Days = 7 | 30 | 90;
export const PeriodPicker = ({ value, onChange }: { value: Days; onChange: (d: Days) => void }) => (
  <Pills
    label="Period" value={value} onChange={onChange}
    options={[{ value: 7, label: "7 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }]}
  />
);

export const formatDay = (day: string, year = false) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: year ? "numeric" : undefined, timeZone: "UTC" });

export interface Series { label: string; color: string; values: number[] }

/** Bars per day, stacked when there are two series. The same numbers are in a table underneath. */
export function DailyBars({ title, days, series }: { title: string; days: string[]; series: Series[] }) {
  const [active, setActive] = useState<number | null>(null);
  const totals = days.map((_, i) => series.reduce((n, s) => n + s.values[i], 0));
  const max = Math.max(...totals, 1);
  const sum = totals.reduce((a, b) => a + b, 0);
  const describe = (i: number) =>
    `${formatDay(days[i])}: ${series.map(s => (series.length > 1 ? `${s.values[i]} ${s.label}` : s.values[i])).join(", ")}`;

  return (
    <figure className={CARD}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-bold text-[var(--text)]">{title}</span>
        <span className="text-xs text-[#6F5140]">
          {active !== null && active < days.length
            ? describe(active)
            : `${sum.toLocaleString("en-US")} in total, busiest day ${sum ? max.toLocaleString("en-US") : 0}`}
        </span>
      </figcaption>
      {series.length > 1 && (
        <div className="mt-2 flex gap-4 text-xs text-[var(--text)]">
          {series.map(s => (
            <span key={s.label} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} /> {s.label}
            </span>
          ))}
        </div>
      )}
      <div aria-hidden="true" className="mt-3 flex h-28 items-stretch border-b border-[var(--border)]" onMouseLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <div
            key={d} onMouseEnter={() => setActive(i)} onTouchStart={() => setActive(i)}
            className={`flex min-w-0 flex-1 flex-col justify-end px-px ${active === i ? "bg-brand-50" : ""}`}
          >
            <div className="mx-auto flex w-full max-w-6 flex-col-reverse gap-px overflow-hidden rounded-t" style={{ height: `${(totals[i] / max) * 100}%` }}>
              {series.map(s => s.values[i] > 0 && (
                <div key={s.label} style={{ background: s.color, flexGrow: s.values[i], minHeight: 2 }} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1 flex justify-between text-[11px] text-[#6F5140]">
        <span>{formatDay(days[0])}</span><span>{formatDay(days[days.length - 1])}</span>
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer py-1 font-semibold text-brand-600">Show as a table</summary>
        <div className="mt-2 max-h-56 overflow-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{title}</caption>
            <thead><tr><th scope="col" className="py-1 pr-3">Day</th>{series.map(s => <th key={s.label} scope="col" className="py-1 pr-3 text-right">{s.label}</th>)}</tr></thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d} className="border-t border-[var(--border)]">
                  <th scope="row" className="py-1 pr-3 font-normal">{formatDay(d)}</th>
                  {series.map(s => <td key={s.label} className="py-1 pr-3 text-right tabular-nums">{s.values[i]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
