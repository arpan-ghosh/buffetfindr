"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2, XCircle, Trash2, RefreshCw, LogOut, Lock,
  ExternalLink, ThumbsUp, ThumbsDown, ShieldCheck, AlertTriangle, RotateCcw,
} from "lucide-react";
import { AdminListings } from "./AdminListings";

interface Submission {
  id: string;
  name: string;
  city: string;
  state: string | null;
  phone: string | null;
  website: string | null;
  notes: string | null;
  status: string | null;
  submitted_at: string | null;
}

interface FlaggedRestaurant {
  place_id: string;
  name: string | null;
  address: string | null;
  state: string | null;
  buffet_score: number | null;
  buffet_confidence: string | null;
  buffet_schedule: string | null;
  is_buffet: boolean | null;
  verified: boolean | null;
  up_votes: number;
  down_votes: number;
  last_vote_at: string | null;
}

interface AdminStats {
  totalBuffets: number;
  discontinuedBuffets: number;
  pendingSubmissions: number;
  flaggedCount: number;
}

type Tab = "submissions" | "feedback" | "listings";
type StatusFilter = "pending" | "approved" | "rejected" | "all";

export function AdminDashboard({
  initialAuthed,
  configured,
}: {
  initialAuthed: boolean;
  configured: boolean;
}) {
  const [authed, setAuthed] = useState(initialAuthed);
  const [secretInput, setSecretInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<Tab>("submissions");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [flagged, setFlagged] = useState<FlaggedRestaurant[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin", { cache: "no-store" });
      if (res.status === 401) {
        setAuthed(false);
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setSubmissions(data.submissions ?? []);
      setFlagged(data.flagged ?? []);
      setStats(data.stats ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authed) loadData();
  }, [authed, loadData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: secretInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sign in failed.");
      setSecretInput("");
      setAuthed(true);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" });
    setAuthed(false);
    setSubmissions([]);
    setFlagged([]);
    setStats(null);
  };

  const updateSubmission = async (id: string, status: "pending" | "approved" | "rejected") => {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "submission", id, status }),
      });
      if (!res.ok) throw new Error("Update failed.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  };

  const deleteSubmission = async (id: string) => {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error("Delete failed.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const moderateRestaurant = async (
    placeId: string,
    action: "mark_discontinued" | "remove_buffet" | "verify_buffet" | "clear_downvotes",
  ) => {
    setBusyId(placeId);
    try {
      const res = await fetch("/api/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "restaurant", place_id: placeId, action }),
      });
      const data = await res.json().catch(() => null) as { error?: string; warning?: string } | null;
      if (!res.ok) throw new Error(data?.error || "Action failed.");
      await loadData();
      if (data?.warning) setError(data.warning);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  };

  const filteredSubmissions = useMemo(() => {
    if (statusFilter === "all") return submissions;
    return submissions.filter(s => (s.status ?? "pending") === statusFilter);
  }, [submissions, statusFilter]);

  if (!configured) {
    return (
      <div className="max-w-md mx-auto mt-16 rounded-2xl bg-white border border-[var(--border)] p-6 shadow-sm">
        <div className="flex items-center gap-2 text-amber-700 font-semibold text-sm mb-2">
          <AlertTriangle size={16} /> Admin not configured
        </div>
        <p className="text-xs text-[var(--muted)] leading-relaxed">
          Set an <code className="rounded bg-amber-50 px-1.5 py-0.5 text-[var(--text)]">ADMIN_SECRET</code> environment variable in Vercel (and <code className="rounded bg-amber-50 px-1.5 py-0.5 text-[var(--text)]">web/.env.local</code> for local use) to unlock the moderation dashboard.
        </p>
      </div>
    );
  }

  if (!authed) {
    return (
      <form
        onSubmit={handleLogin}
        className="max-w-sm mx-auto mt-16 rounded-2xl bg-white border border-[var(--border)] p-6 shadow-sm flex flex-col gap-4"
      >
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-xl bg-brand-50 flex items-center justify-center text-brand-500">
            <Lock size={16} />
          </div>
          <div>
            <h1 className="text-base font-bold text-[var(--text)]">Admin Sign In</h1>
            <p className="text-xs text-[var(--muted)]">BuffetFindr moderation dashboard</p>
          </div>
        </div>

        <input
          type="password"
          placeholder="Enter ADMIN_SECRET"
          value={secretInput}
          onChange={e => setSecretInput(e.target.value)}
          required
          autoFocus
          className="w-full rounded-xl border border-[var(--border)] bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-400"
        />

        {authError && <p className="text-xs text-red-600">{authError}</p>}

        <button
          type="submit"
          disabled={authLoading}
          className="rounded-xl bg-brand-500 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 transition-colors disabled:opacity-60"
        >
          {authLoading ? "Signing in..." : "Sign In"}
        </button>
      </form>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-[var(--text)]">Moderation Dashboard</h1>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Correct listings, review user-submitted buffets and community &ldquo;No buffet&rdquo; flags
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--text)] hover:bg-gray-50 transition-colors disabled:opacity-60"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] transition-colors"
          >
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="rounded-2xl bg-white border border-[var(--border)] p-4">
            <p className="text-xl font-bold text-[var(--text)]">{stats.totalBuffets.toLocaleString()}</p>
            <p className="text-xs text-[var(--muted)]">Active buffets</p>
          </div>
          <div className="rounded-2xl bg-white border border-[var(--border)] p-4">
            <p className="text-xl font-bold text-brand-500">{stats.pendingSubmissions}</p>
            <p className="text-xs text-[var(--muted)]">Pending submissions</p>
          </div>
          <div className="rounded-2xl bg-white border border-[var(--border)] p-4">
            <p className="text-xl font-bold text-amber-600">{stats.flaggedCount}</p>
            <p className="text-xs text-[var(--muted)]">Downvoted restaurants</p>
          </div>
          <div className="rounded-2xl bg-white border border-[var(--border)] p-4">
            <p className="text-xl font-bold text-red-600">{stats.discontinuedBuffets}</p>
            <p className="text-xs text-[var(--muted)]">Marked discontinued</p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 mb-5">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-5 border-b border-[var(--border)] pb-3">
        <button
          onClick={() => setTab("submissions")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
            tab === "submissions"
              ? "bg-brand-500 text-white shadow-sm"
              : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-brand-300"
          }`}
        >
          User Submissions ({submissions.length})
        </button>
        <button
          onClick={() => setTab("feedback")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
            tab === "feedback"
              ? "bg-brand-500 text-white shadow-sm"
              : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-brand-300"
          }`}
        >
          Flagged Feedback ({flagged.length})
        </button>
        <button
          onClick={() => setTab("listings")}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
            tab === "listings"
              ? "bg-brand-500 text-white shadow-sm"
              : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-brand-300"
          }`}
        >
          Listings
        </button>
      </div>

      {tab === "listings" && <AdminListings onSignedOut={() => setAuthed(false)} />}

      {/* Submissions tab */}
      {tab === "submissions" && (
        <div>
          <div className="flex gap-1.5 mb-4 flex-wrap">
            {(["pending", "approved", "rejected", "all"] as const).map(st => {
              const count =
                st === "all"
                  ? submissions.length
                  : submissions.filter(s => (s.status ?? "pending") === st).length;
              return (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition-all ${
                    statusFilter === st
                      ? "bg-[var(--text)] text-white"
                      : "bg-white border border-[var(--border)] text-[var(--muted)] hover:border-gray-400"
                  }`}
                >
                  {st} ({count})
                </button>
              );
            })}
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--border)] p-10 text-center text-sm text-[var(--muted)]">
              No {statusFilter === "all" ? "" : statusFilter} submissions.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredSubmissions.map(sub => {
                const st = sub.status ?? "pending";
                const mapsSearch = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${sub.name} ${sub.city} ${sub.state ?? ""}`)}`;
                const isBusy = busyId === sub.id;
                return (
                  <div
                    key={sub.id}
                    className="rounded-2xl bg-white border border-[var(--border)] p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-sm font-bold text-[var(--text)]">{sub.name}</h2>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              st === "approved"
                                ? "bg-green-100 text-green-700"
                                : st === "rejected"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {st}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--muted)] mt-0.5">
                          {sub.city}{sub.state ? `, ${sub.state}` : ""}
                          {sub.submitted_at ? ` · ${new Date(sub.submitted_at).toLocaleDateString()}` : ""}
                        </p>
                      </div>

                      <a
                        href={mapsSearch}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-brand-500 hover:underline"
                      >
                        Find on Google Maps <ExternalLink size={11} />
                      </a>
                    </div>

                    {(sub.phone || sub.website || sub.notes) && (
                      <div className="text-xs text-[var(--text)] bg-[var(--bg)] rounded-xl p-3 flex flex-col gap-1">
                        {sub.phone && <p><span className="text-[var(--muted)]">Phone:</span> {sub.phone}</p>}
                        {sub.website && (
                          <p>
                            <span className="text-[var(--muted)]">Website:</span>{" "}
                            <a href={sub.website} target="_blank" rel="noopener noreferrer" className="text-brand-500 underline">
                              {sub.website}
                            </a>
                          </p>
                        )}
                        {sub.notes && <p><span className="text-[var(--muted)]">Notes:</span> {sub.notes}</p>}
                      </div>
                    )}

                    <div className="flex items-center gap-2 flex-wrap">
                      {st !== "approved" && (
                        <button
                          disabled={isBusy}
                          onClick={() => updateSubmission(sub.id, "approved")}
                          className="inline-flex items-center gap-1 rounded-xl bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          <CheckCircle2 size={13} /> Approve
                        </button>
                      )}
                      {st !== "rejected" && (
                        <button
                          disabled={isBusy}
                          onClick={() => updateSubmission(sub.id, "rejected")}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <XCircle size={13} /> Reject
                        </button>
                      )}
                      {st !== "pending" && (
                        <button
                          disabled={isBusy}
                          onClick={() => updateSubmission(sub.id, "pending")}
                          className="inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-50"
                        >
                          <RotateCcw size={13} /> Reopen
                        </button>
                      )}
                      <button
                        disabled={isBusy}
                        onClick={() => deleteSubmission(sub.id)}
                        className="ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-red-600 disabled:opacity-50"
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Feedback tab */}
      {tab === "feedback" && (
        <div>
          {flagged.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[var(--border)] p-10 text-center text-sm text-[var(--muted)]">
              No restaurants have downvotes right now.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {flagged.map(item => {
                const isBusy = busyId === item.place_id;
                return (
                  <div
                    key={item.place_id}
                    className="rounded-2xl bg-white border border-[var(--border)] p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link
                            href={`/restaurant/${item.place_id}`}
                            className="text-sm font-bold text-[var(--text)] hover:text-brand-600"
                          >
                            {item.name ?? item.place_id}
                          </Link>
                          {item.is_buffet === false && (
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600">
                              Hidden
                            </span>
                          )}
                          {item.buffet_schedule && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              {item.buffet_schedule}
                            </span>
                          )}
                          {item.buffet_score != null && (
                            <span className="text-[11px] text-[var(--muted)]">
                              score {item.buffet_score}
                            </span>
                          )}
                        </div>
                        {item.address && (
                          <p className="text-xs text-[var(--muted)] mt-0.5">{item.address}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs font-semibold">
                        <span className="inline-flex items-center gap-1 text-green-700">
                          <ThumbsUp size={13} /> {item.up_votes}
                        </span>
                        <span className="inline-flex items-center gap-1 text-red-600">
                          <ThumbsDown size={13} /> {item.down_votes}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        disabled={isBusy}
                        onClick={() => moderateRestaurant(item.place_id, "mark_discontinued")}
                        className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                      >
                        Mark Discontinued
                      </button>
                      <button
                        disabled={isBusy}
                        onClick={() => moderateRestaurant(item.place_id, "remove_buffet")}
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        Remove from Buffets
                      </button>
                      <button
                        disabled={isBusy}
                        onClick={() => moderateRestaurant(item.place_id, "verify_buffet")}
                        className="inline-flex items-center gap-1 rounded-xl border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700 hover:bg-green-100 disabled:opacity-50"
                      >
                        <ShieldCheck size={13} /> Verify Buffet
                      </button>
                      <button
                        disabled={isBusy}
                        onClick={() => moderateRestaurant(item.place_id, "clear_downvotes")}
                        className="ml-auto rounded-xl border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-50"
                      >
                        Clear Downvotes
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
