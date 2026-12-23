"use client";

import { useCallback, useState } from "react";
import { AlertTriangle, Lock, LogOut, RefreshCw } from "lucide-react";
import { AdminFeedback } from "./AdminFeedback";
import { AdminInbox } from "./AdminInbox";
import { AdminListings, type ListingTarget } from "./AdminListings";
import { AdminOverview, type AdminTab } from "./AdminOverview";
import { AdminSubmissions } from "./AdminSubmissions";
import { AdminTraffic } from "./AdminTraffic";
import { CARD, ErrorNote, FIELD, SMALL_BUTTON, adminCall, errorText, type Days } from "./admin-ui";

const TABS: { key: AdminTab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "inbox", label: "Inbox" },
  { key: "listings", label: "Listings" },
  { key: "feedback", label: "Feedback" },
  { key: "traffic", label: "Traffic" },
  { key: "submissions", label: "Suggested" },
];

/** `mode` is how to sign in, or null when nothing is configured (see lib/admin-auth.ts). */
export function AdminDashboard({ initialAuthed, mode }: { initialAuthed: boolean; mode: "password" | "secret" | null }) {
  const [authed, setAuthed] = useState(initialAuthed);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [days, setDays] = useState<Days>(30);
  const [refreshKey, setRefreshKey] = useState(0);
  const [target, setTarget] = useState<ListingTarget & { seq: number }>({ seq: 0 });
  const [error, setError] = useState<string | null>(null);

  const onSignedOut = useCallback(() => setAuthed(false), []);
  const openTab = (next: AdminTab) => { setTab(next); window.scrollTo({ top: 0 }); };
  const openListing = (t: ListingTarget) => { setTarget(prev => ({ ...t, seq: prev.seq + 1 })); openTab("listings"); };
  const openPlace = (placeId: string) => openListing({ placeId });

  if (!mode) {
    return (
      <div className={`${CARD} mx-4 mt-16 max-w-md !p-6 shadow-sm sm:mx-auto`}>
        <h1 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-800"><AlertTriangle size={16} aria-hidden="true" /> Sign-in isn&rsquo;t set up</h1>
        <p className="text-sm leading-relaxed text-[#6F5140]">
          Set ADMIN_USERNAME and ADMIN_PASSWORD_HASH on the server, then redeploy. <code>npm run admin:password</code> makes the hash.
        </p>
      </div>
    );
  }
  if (!authed) return <SignIn mode={mode} onSignedIn={() => { setTab("overview"); setAuthed(true); }} />;

  const signOut = async () => {
    setError(null);
    try {
      await adminCall("/api/admin/auth", onSignedOut, { method: "DELETE" });
      setAuthed(false);
    } catch (err) {
      setError(`You are still signed in. ${errorText(err)}`);
    }
  };
  const shared = { onSignedOut, refreshKey };
  const period = { days, onDays: setDays };

  return (
    <div className="mx-auto max-w-4xl px-4 py-5 text-[var(--text)]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold">Dashboard</h1>
        <div className="flex gap-2">
          <button type="button" onClick={() => setRefreshKey(k => k + 1)} className={SMALL_BUTTON}><RefreshCw size={13} aria-hidden="true" /> Refresh</button>
          <button type="button" onClick={signOut} className={SMALL_BUTTON}><LogOut size={13} aria-hidden="true" /> Sign out</button>
        </div>
      </div>
      <nav aria-label="Dashboard sections" className="mb-5 grid grid-cols-3 gap-2 border-b border-[var(--border)] pb-4 sm:flex">
        {TABS.map(t => (
          <button
            key={t.key} type="button" aria-current={tab === t.key ? "page" : undefined} onClick={() => openTab(t.key)}
            className={`min-h-10 rounded-full px-4 py-1.5 text-xs font-semibold ${
              tab === t.key ? "bg-brand-500 text-white shadow-sm" : "border border-[var(--border)] bg-white text-[#6F5140] hover:border-brand-400"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      {tab === "overview" && <AdminOverview {...shared} {...period} onOpen={openTab} />}
      {tab === "inbox" && <AdminInbox {...shared} onOpenListing={openListing} />}
      {tab === "listings" && <AdminListings key={target.seq} target={target} onSignedOut={onSignedOut} />}
      {tab === "feedback" && <AdminFeedback {...shared} {...period} onOpenListing={openPlace} />}
      {tab === "traffic" && <AdminTraffic {...shared} {...period} onOpenListing={openPlace} />}
      {tab === "submissions" && <AdminSubmissions {...shared} />}
    </div>
  );
}

function SignIn({ mode, onSignedIn }: { mode: "password" | "secret"; onSignedIn: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await adminCall("/api/admin/auth", () => {}, {
        method: "POST", body: JSON.stringify(mode === "password" ? { username, password } : { secret: password }),
      });
      onSignedIn();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={`${CARD} mx-4 mt-16 flex max-w-sm flex-col gap-4 !p-6 shadow-sm sm:mx-auto`}>
      <h1 className="flex items-center gap-2 text-base font-bold"><Lock size={18} className="text-brand-500" aria-hidden="true" /> Sign in</h1>
      {mode === "password" && (
        <label className="text-sm font-semibold">
          Username
          <input
            type="text" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required
            value={username} onChange={e => setUsername(e.target.value)} className={`${FIELD} mt-1 w-full font-normal`}
          />
        </label>
      )}
      <label className="text-sm font-semibold">
        {mode === "password" ? "Password" : "Admin secret"}
        <input
          type="password" name="password" autoComplete="current-password" required
          value={password} onChange={e => setPassword(e.target.value)} className={`${FIELD} mt-1 w-full font-normal`}
        />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-brand-500 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60">
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
