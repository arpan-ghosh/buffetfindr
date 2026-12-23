"use client";

import { useEffect, useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";

type Vote = "up" | "down" | null;
const NONE = { up: 0, down: 0 };

/** Same votes, storage key and API as the current site. */
export function Votes({ placeId }: { placeId: string }) {
  const [votes, setVotes] = useState(NONE);
  const [mine, setMine] = useState<Vote>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const key = `vote_${placeId}`;

  useEffect(() => {
    let gone = false;
    setVotes(NONE);
    setFailed(false);
    try { setMine((localStorage.getItem(key) as Vote) ?? null); } catch { setMine(null); }
    fetch(`/api/feedback?ids=${placeId}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (!gone && d?.[placeId]) setVotes(d[placeId]); })
      .catch(() => {});
    return () => { gone = true; };
  }, [placeId, key]);

  const remember = (v: Vote) => {
    try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } catch { /* the vote still counts */ }
  };

  const vote = async (v: "up" | "down") => {
    if (busy) return;
    const before = { mine, votes };
    const next: Vote = mine === v ? null : v;
    const count = { ...votes };
    if (mine) count[mine] = Math.max(0, count[mine] - 1);
    if (next) count[next] += 1;
    setBusy(true); setFailed(false); setMine(next); setVotes(count); remember(next);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ place_id: placeId, vote: v, previous: mine }),
      });
      if (!res.ok) throw new Error("not saved");
    } catch {
      setMine(before.mine); setVotes(before.votes); remember(before.mine); setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const total = votes.up + votes.down;
  return (
    <div className="bf-votes">
      <p id={`q-${placeId}`}>Been here? Is there a buffet?</p>
      <div role="group" aria-labelledby={`q-${placeId}`}>
        <button type="button" aria-pressed={mine === "up"} onClick={() => vote("up")}><ThumbsUp size={18} aria-hidden="true" /> Yes{votes.up > 0 && <em>{votes.up}</em>}</button>
        <button type="button" aria-pressed={mine === "down"} onClick={() => vote("down")}><ThumbsDown size={18} aria-hidden="true" /> No{votes.down > 0 && <em>{votes.down}</em>}</button>
      </div>
      <small role="status">
        {failed ? "That didn’t save. Please try again." : mine ? "Thanks. Tap it again to undo." : total ? `${total} ${total === 1 ? "person has" : "people have"} answered.` : "No answers yet."}
      </small>
    </div>
  );
}
