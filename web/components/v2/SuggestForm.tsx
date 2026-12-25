"use client";

import { useState } from "react";
import { REGION_DEFS, REGION_KEYS } from "@/lib/regions";
import { Dialog } from "./Dialog";

const STATES = [...new Set(REGION_KEYS.flatMap(k => REGION_DEFS[k].states))].sort();
const EMPTY = { name: "", city: "", state: "", phone: "", website: "", notes: "" };

/** "Suggest a buffet": the same review queue as the current site. */
export function SuggestForm({ open, onClose, region }: { open: boolean; onClose: () => void; region?: string }) {
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const state = form.state || REGION_DEFS[region ?? ""]?.states[0] || "";
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  const close = () => { onClose(); if (status === "sent") { setForm(EMPTY); setStatus("idle"); } };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("sending"); setError("");
    try {
      const res = await fetch("/api/submissions", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, state }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error);
      setStatus("sent");
    } catch (err) {
      setError((err instanceof Error && err.message) || "We couldn’t send that. Please try again.");
      setStatus("idle");
    }
  };

  return (
    <Dialog open={open} onClose={close} title="Suggest a buffet">
      {status === "sent" ? (
        <p role="status" className="bf-form"><b>Thanks. We’ll check {form.name} and add it if it has a buffet.</b></p>
      ) : (
        <form onSubmit={submit} className="bf-form">
          <label className="is-wide"><span>Restaurant name</span><input required value={form.name} onChange={set("name")} /></label>
          <label><span>City</span><input required value={form.city} onChange={set("city")} /></label>
          <label>
            <span>State, province or country</span>
            <select required value={state} onChange={set("state")}>
              <option value="" disabled>Choose…</option>
              {STATES.map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label><span>Phone <small>(optional)</small></span><input type="tel" value={form.phone} onChange={set("phone")} /></label>
          <label><span>Website <small>(optional)</small></span><input type="url" placeholder="https://" value={form.website} onChange={set("website")} /></label>
          <label className="is-wide"><span>How do you know it has a buffet? <small>(optional)</small></span><textarea rows={3} value={form.notes} onChange={set("notes")} /></label>
          {error && <p role="alert" className="bf-error">{error}</p>}
          <button type="submit" className="bf-btn is-main" disabled={status === "sending"}>{status === "sending" ? "Sending…" : "Send for review"}</button>
        </form>
      )}
    </Dialog>
  );
}
