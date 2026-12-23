"use client";

import { useState } from "react";
import { SUPPORT_EMAIL, mailtoLink } from "@/lib/contact";
import { CORRECTION_FIELDS, PILOT_MESSAGE_LABEL, correctionLines, validateCorrection, type ContactTopic, type CorrectionField } from "@/lib/correction-form";

const PROPS: Partial<Record<CorrectionField, React.InputHTMLAttributes<HTMLInputElement>>> = {
  person: { autoComplete: "name", placeholder: "Owner, manager…" },
  email: { type: "email", autoComplete: "email" },
  buffet: { placeholder: "Fri to Sun, 11:30 AM to 3 PM, $18" },
};
const EMPTY = { restaurant: "", city: "", person: "", email: "", buffet: "", message: "", company: "" };
const COPY: Record<ContactTopic, { button: string; subject: string }> = {
  correction: { button: "Correct my listing", subject: "Claim or correct my BuffetFindr listing" },
  pilot: { button: "Ask about the pilot", subject: "Question about the free 60-day pilot" },
};

/** A button and the form it opens under it. Uses the same rules and API as the current site. */
export function OwnerForm({ topic, canSend }: { topic: ContactTopic; canSend: boolean }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");
  const id = `${topic}-form`;
  const checked = validateCorrection({ ...form, topic });
  const email = mailtoLink(SUPPORT_EMAIL, COPY[topic].subject, "form" in checked ? correctionLines(checked.form) : []);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm(f => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if ("error" in checked) return setError(checked.error);
    if (!canSend) { window.location.href = email; return; }
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, topic }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error);
      setStatus("sent");
    } catch (err) {
      setError((err instanceof Error && err.message) || "We couldn’t send your message.");
      setStatus("idle");
    }
  };

  return (
    <div className="bf-owner-form">
      <button type="button" className={`bf-btn${topic === "pilot" ? " is-main" : ""}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        {COPY[topic].button}
      </button>
      <div id={id} hidden={!open} className="bf-sheet">
        {status === "sent" ? (
          <p role="status"><b>Thank you, your message was sent.</b> We’ll reply to {form.email}.</p>
        ) : (
          <form onSubmit={submit} className="bf-form">
            <p>Goes to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.</p>
            {(Object.keys(CORRECTION_FIELDS) as CorrectionField[]).map(k => {
              const { max, required } = CORRECTION_FIELDS[k];
              const label = k === "message" && topic === "pilot" ? PILOT_MESSAGE_LABEL : CORRECTION_FIELDS[k].label;
              const common = { value: form[k], onChange: set(k), maxLength: max, required };
              return (
                <label key={k} className={k === "message" || k === "buffet" ? "is-wide" : undefined}>
                  <span>{label}{!required && (k !== "message" || topic === "pilot") && <small> (optional)</small>}</span>
                  {k === "message" ? <textarea rows={4} {...common} /> : <input type="text" {...common} {...PROPS[k]} />}
                </label>
              );
            })}
            <input type="text" name="company" value={form.company} onChange={set("company")} tabIndex={-1} autoComplete="off" aria-hidden="true" hidden />
            {error && (
              <p role="alert" className="bf-error">
                {error}{"form" in checked && <> You can <a href={email}>send it from your email app</a> instead.</>}
              </p>
            )}
            <button type="submit" className="bf-btn is-main" disabled={status === "sending"}>
              {status === "sending" ? "Sending…" : canSend ? "Send" : "Continue in my email app"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
