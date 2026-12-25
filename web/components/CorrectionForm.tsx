"use client";

import { useState } from "react";
import { CheckCircle2, Mail, Send } from "lucide-react";
import { SUPPORT_EMAIL, mailtoLink } from "@/lib/contact";
import { CORRECTION_FIELDS, PILOT_MESSAGE_LABEL, correctionLines, validateCorrection, type ContactTopic, type CorrectionField } from "@/lib/correction-form";

const FIELD_PROPS: Partial<Record<CorrectionField, React.InputHTMLAttributes<HTMLInputElement>>> = {
  person: { autoComplete: "name", placeholder: "Owner, manager..." },
  email: { type: "email", autoComplete: "email" },
  buffet: { placeholder: "Fri to Sun, 11:30 AM to 3 PM, $18" },
};
const INPUT =
  "mt-1 w-full rounded-xl border border-[var(--border)] bg-white px-3 py-2.5 text-base font-normal outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30";
const EMPTY = { restaurant: "", city: "", person: "", email: "", buffet: "", message: "", company: "" };

const BUTTON_LABEL: Record<ContactTopic, string> = {
  correction: "Claim or correct my listing",
  pilot: "Ask about the pilot",
};
const SUBJECT: Record<ContactTopic, string> = {
  correction: "Claim or correct my BuffetFindr listing",
  pilot: "Question about the free 60-day pilot",
};

/** A button and the form it opens in place. `children` is an optional button before it. */
export function CorrectionForm({ topic = "correction", canSend, buttonClass, submitClass, children }: {
  topic?: ContactTopic;
  canSend: boolean; // false when messages can't be saved: the form then opens the visitor's email app
  buttonClass: string;
  submitClass: string;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm(f => ({ ...f, [key]: e.target.value }));

  const formId = `${topic}-form`;
  const checked = validateCorrection({ ...form, topic });
  const emailLink = mailtoLink(
    SUPPORT_EMAIL,
    SUBJECT[topic],
    "form" in checked ? correctionLines(checked.form) : [],
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if ("error" in checked) return setError(checked.error);
    if (!canSend) {
      window.location.href = emailLink;
      return;
    }
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, topic }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error);
      setStatus("sent");
    } catch (err) {
      setError((err instanceof Error && err.message) || "We couldn't send your message.");
      setStatus("idle");
    }
  };

  return (
    <>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        {children}
        <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls={formId} className={buttonClass}>
          <Mail size={18} aria-hidden="true" /> {BUTTON_LABEL[topic]}
        </button>
      </div>

      <div id={formId} hidden={!open} className="mt-5 rounded-2xl border border-[var(--border)] bg-white p-5 sm:p-6">
        {status === "sent" ? (
          <p role="status" className="flex items-start gap-3 text-base">
            <CheckCircle2 size={22} aria-hidden="true" className="flex-shrink-0 text-green-600" />
            <span><strong>Thank you, your message was sent.</strong> We&rsquo;ll reply to {form.email}.</span>
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="break-words text-sm">
              <strong>To:</strong>{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-brand-600 underline">{SUPPORT_EMAIL}</a>
            </p>
            {(Object.keys(CORRECTION_FIELDS) as CorrectionField[]).map(key => {
              const { max, required } = CORRECTION_FIELDS[key];
              const label = key === "message" && topic === "pilot" ? PILOT_MESSAGE_LABEL : CORRECTION_FIELDS[key].label;
              const common = { value: form[key], onChange: set(key), maxLength: max, required, className: INPUT };
              return (
                <label key={key} className="block text-sm font-semibold">
                  {label}{!required && (key !== "message" || topic === "pilot") && <span className="font-normal text-[var(--muted)]"> (optional)</span>}
                  {key === "message" ? <textarea rows={4} {...common} /> : <input type="text" {...common} {...FIELD_PROPS[key]} />}
                </label>
              );
            })}
            <input
              type="text" name="company" value={form.company} onChange={set("company")}
              tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden"
            />
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
                {"form" in checked && <> You can <a href={emailLink} className="font-semibold underline">send it from your email app</a> instead.</>}
              </p>
            )}
            <button type="submit" disabled={status === "sending"} className={`${submitClass} w-full disabled:opacity-60 sm:w-auto`}>
              <Send size={18} aria-hidden="true" />
              {status === "sending" ? "Sending…" : canSend ? "Send" : "Continue in my email app"}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
