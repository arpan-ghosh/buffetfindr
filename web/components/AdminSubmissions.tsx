"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ExternalLink, RotateCcw, Trash2, XCircle } from "lucide-react";
import { ErrorNote, Loading, adminCall, errorText, useAdminData } from "./admin-ui";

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

type StatusFilter = "pending" | "approved" | "rejected" | "all";

/** Restaurants visitors suggested with "Submit a Buffet". Approving only marks them; adding one is a scraper step. */
export function AdminSubmissions({ onSignedOut, refreshKey }: { onSignedOut: () => void; refreshKey: number }) {
  const { data, error: loadError, reload } = useAdminData<{ submissions: Submission[] }>("/api/admin", onSignedOut, refreshKey);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const submissions = useMemo(() => data?.submissions ?? [], [data]);
  const filteredSubmissions = useMemo(
    () => (statusFilter === "all" ? submissions : submissions.filter(s => (s.status ?? "pending") === statusFilter)),
    [submissions, statusFilter],
  );

  const change = async (id: string, method: "PATCH" | "DELETE", body: Record<string, unknown>) => {
    setBusyId(id);
    setActionError(null);
    try {
      await adminCall("/api/admin", onSignedOut, { method, body: JSON.stringify(body) });
      reload();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      setBusyId(null);
    }
  };
  const updateSubmission = (id: string, status: StatusFilter) => change(id, "PATCH", { kind: "submission", id, status });
  const deleteSubmission = (id: string) => change(id, "DELETE", { id });

  const error = actionError ?? loadError;
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Loading />;

  return (
    <div className="flex flex-col gap-3">
      <ErrorNote>{error}</ErrorNote>
      <p className="text-xs text-[#6F5140]">Approving a suggestion only marks it here. The restaurant still has to be added to the site separately.</p>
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
                          <a href={/^https?:\/\//i.test(sub.website) ? sub.website : undefined} target="_blank" rel="noopener noreferrer" className="break-all text-brand-600 underline">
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
                      onClick={() => { if (window.confirm(`Delete the suggestion “${sub.name}” for good?`)) void deleteSubmission(sub.id); }}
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
    </div>
  );
}
