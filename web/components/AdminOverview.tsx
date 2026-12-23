"use client";

import { ChevronRight, CheckCircle2 } from "lucide-react";
import { CARD, ErrorNote, Loading, PeriodPicker, formatDay, useAdminData, type Days } from "./admin-ui";

export type AdminTab = "overview" | "inbox" | "listings" | "feedback" | "submissions" | "traffic";

interface Overview {
  attention: {
    new_messages: number; open_messages: number; email_failures: number; pending_submissions: number;
    disputed: number; active_buffets: number; discontinued: number;
  };
  totals: Record<string, { now: number; before: number } | undefined>;
  firstDay: string | null;
  daysCollected: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function AdminOverview({ days, onDays, onOpen, onSignedOut, refreshKey }: {
  days: Days; onDays: (d: Days) => void; onOpen: (tab: AdminTab) => void; onSignedOut: () => void; refreshKey: number;
}) {
  const { data, error } = useAdminData<Overview>(`/api/admin/overview?days=${days}`, onSignedOut, refreshKey);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Loading />;
  const a = data.attention;

  const todo = ([
    [a.new_messages, plural(a.new_messages, "new message") + " from restaurants", "inbox"],
    [a.open_messages, plural(a.open_messages, "message") + " in progress", "inbox"],
    [a.pending_submissions, plural(a.pending_submissions, "suggested restaurant") + " to review", "submissions"],
    [a.disputed, plural(a.disputed, "listed buffet") + " with 2 or more “No buffet” votes, and at least as many as “Yes”", "feedback"],
  ] as [number, string, AdminTab][]).filter(([n]) => n > 0);

  const total = (...keys: string[]) => keys.reduce(
    (sum, k) => ({ now: sum.now + (data.totals[k]?.now ?? 0), before: sum.before + (data.totals[k]?.before ?? 0) }),
    { now: 0, before: 0 },
  );
  // Comparing with days before counting started would show growth that isn't real.
  const comparable = data.daysCollected >= days * 2;

  return (
    <div className="flex flex-col gap-6">
      <section>
        <h2 className="mb-2 text-sm font-bold">Needs your attention</h2>
        {todo.length === 0 ? (
          <p className={`${CARD} flex items-center gap-2 text-sm`}><CheckCircle2 size={18} className="text-green-600" aria-hidden="true" /> Nothing right now.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {todo.map(([, text, tab]) => (
              <li key={text}>
                <button type="button" onClick={() => onOpen(tab)} className={`${CARD} flex w-full items-center justify-between gap-3 text-left text-sm font-semibold hover:border-brand-400`}>
                  {text} <ChevronRight size={16} className="flex-shrink-0" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {a.email_failures > 0 && (
          <p className="mt-2 text-xs text-[#6F5140]">
            The email copy failed for {plural(a.email_failures, "new message")}. They are safe in the inbox.
          </p>
        )}
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Last {days} days, compared with the {days} before</h2>
          <PeriodPicker value={days} onChange={onDays} />
        </div>
        <ErrorNote>{error}</ErrorNote>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Page views" {...total("page_view")} compare={comparable} />
          <Stat label="Restaurant views" {...total("listing_view")} compare={comparable} />
          <Stat label="Clicks to restaurants" hint="Directions, Call and Website" {...total("click_directions", "click_phone", "click_website")} compare={comparable} />
          <Stat label="Searches" {...total("search")} compare={comparable} />
          <Stat label="“Yes” votes" {...total("votes_up")} compare />
          <Stat label="“No buffet” votes" {...total("votes_down")} compare />
          <Stat label="Messages" {...total("messages")} compare={comparable} />
          <Stat label="Suggested restaurants" {...total("submissions")} compare />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#6F5140]">
          {data.firstDay
            ? `Views, clicks and searches have been counted since ${formatDay(data.firstDay, true)}.`
            : "Views, clicks and searches are counted from the day this dashboard went live. Nothing yet."}{" "}
          They count actions, not different people. Days are in US Eastern time.
        </p>
      </section>

      <p className="text-xs text-[#6F5140]">
        On the site now: {plural(a.active_buffets, "active buffet")}. Marked discontinued: {a.discontinued.toLocaleString("en-US")}.
      </p>
    </div>
  );
}

function Stat({ label, hint, now, before, compare }: { label: string; hint?: string; now: number; before: number; compare: boolean }) {
  const change = before > 0 ? Math.round(((now - before) / before) * 100) : null;
  return (
    <div className={CARD}>
      <p className="text-2xl font-bold tabular-nums">{now.toLocaleString("en-US")}</p>
      <p className="text-xs font-semibold">{label}</p>
      {hint && <p className="text-[11px] text-[#6F5140]">{hint}</p>}
      <p className="mt-1 text-[11px] text-[#6F5140]">
        {!compare ? "Too early to compare"
          : `${before.toLocaleString("en-US")} before${change !== null && before >= 10 ? ` (${change > 0 ? "+" : ""}${change}%)` : ""}`}
      </p>
    </div>
  );
}
