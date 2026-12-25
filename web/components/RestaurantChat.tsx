"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, MessageCircle, Send } from "lucide-react";
import { cn } from "@/lib/utils";

/** Off until the database tables and AWS role exist (see CLAUDE.md, "Chat"). */
export const CHAT_ENABLED = process.env.NEXT_PUBLIC_CHAT_ENABLED === "1";

const MAX_QUESTION = 300;
const ABOUT_ONE = ["What are today's hours?", "Is there a vegetarian spread?", "How much is the lunch buffet?", "Is there parking?"];
const ABOUT_ANY = ["Buffets in Rockville?", "Weekend buffets in Edison?", "Buffets near Fremont?"];

interface Source {
  label: string;
  url?: string;
}

interface Message {
  role: "user" | "assistant";
  text: string;
  sources?: Source[];
  failed?: boolean;
}

/** Restaurants already warmed during this visit. */
const warmed = new Set<string>();

function readSources(header: string | null): Source[] {
  if (!header) return [];
  try {
    const bytes = Uint8Array.from(atob(header), c => c.charCodeAt(0));
    const list = JSON.parse(new TextDecoder().decode(bytes));
    return Array.isArray(list) ? list.filter(s => typeof s?.label === "string") : [];
  } catch {
    return [];
  }
}

const post = (body: object, signal?: AbortSignal) =>
  fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

interface Props {
  /** The restaurant being looked at; without it the chat takes general questions. */
  placeId?: string;
  name?: string;
  className?: string;
}

/** Everything shown here — the model's words and source names — is rendered as text. */
export function RestaurantChat({ placeId, name, className }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);

  // Opening a restaurant lets the server read its website ahead of any question.
  useEffect(() => {
    if (!CHAT_ENABLED || !placeId || warmed.has(placeId)) return;
    const timer = setTimeout(() => {
      warmed.add(placeId);
      post({ warm: true, place_id: placeId }).catch(() => {});
    }, 800); // not for restaurants merely clicked past
    return () => clearTimeout(timer);
  }, [placeId]);

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages]);

  if (!CHAT_ENABLED) return null;

  const ask = async (raw: string) => {
    const question = raw.trim();
    if (!question || busy) return;
    setBusy(true);
    setInput("");

    const history = messages.filter(m => !m.failed && m.text).slice(-4).map(({ role, text }) => ({ role, text }));
    setMessages(prev => [...prev, { role: "user", text: question }, { role: "assistant", text: "" }]);
    const update = (change: Partial<Message>) =>
      setMessages(prev => [...prev.slice(0, -1), { ...prev[prev.length - 1], ...change }]);

    controller.current = new AbortController();
    let text = "";
    try {
      const res = await post({ question, place_id: placeId, history }, controller.current.signal);
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        update({ text: data?.error ?? "Chat isn't available right now.", failed: true });
        return;
      }
      const sources = readSources(res.headers.get("X-Chat-Sources"));
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        text += value;
        update({ text });
      }
      update({ text: text || "No answer came back. Try again.", sources, failed: !text });
    } catch {
      if (!controller.current.signal.aborted) {
        update({ text: text ? `${text} … (the answer was cut off)` : "Couldn't reach the chat. Try again.", failed: true });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label={name ? `Ask about ${name}` : "Ask about buffets"}
      className={cn("rounded-2xl border border-[var(--border)] bg-white p-4", className)}
    >
      <div className="flex items-center gap-2 mb-3">
        <MessageCircle size={15} className="text-brand-500" />
        <p className="text-sm font-semibold text-[var(--text)]">{name ? "Ask about this place" : "Ask about buffets"}</p>
      </div>

      {messages.length > 0 && (
        <div ref={log} aria-live="polite" className="flex flex-col gap-2 max-h-72 overflow-y-auto mb-3 -mr-3 pr-3">
          {messages.map((m, i) => (
            <div
              key={i}
              className={cn(
                "max-w-[90%] rounded-2xl px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words",
                m.role === "user"
                  ? "self-end bg-brand-500 text-white"
                  : "self-start bg-gray-50 border border-[var(--border)] text-[var(--text)]",
              )}
            >
              {m.text || <Loader2 size={14} className="animate-spin text-brand-500" aria-label="Thinking" />}
              {m.sources && m.sources.length > 0 && (
                <p className="mt-1.5 text-[10px] text-[var(--muted)]">
                  From:{" "}
                  {m.sources.map((s, j) => (
                    <span key={j}>
                      {j > 0 && " · "}
                      {s.url && /^https?:\/\//i.test(s.url) ? (
                        <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">
                          {s.label}
                        </a>
                      ) : (
                        s.label
                      )}
                    </span>
                  ))}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {messages.length === 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {(placeId ? ABOUT_ONE : ABOUT_ANY).map(suggestion => (
            <button
              key={suggestion}
              type="button"
              onClick={() => ask(suggestion)}
              className="rounded-full border border-[var(--border)] bg-white px-2.5 py-1 text-xs text-[var(--text)] hover:bg-brand-50 transition-colors"
            >
              {suggestion}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={e => {
          e.preventDefault();
          ask(input);
        }}
        className="flex gap-2"
      >
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          maxLength={MAX_QUESTION}
          placeholder={placeId ? "Parking, vegan options, price…" : "Name a restaurant or city…"}
          aria-label="Your question"
          className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-brand-400"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          aria-label="Send question"
          className="flex items-center justify-center rounded-xl bg-brand-500 px-3 text-white hover:bg-brand-600 disabled:opacity-40 transition-colors"
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
        </button>
      </form>
      <p className="mt-2 text-[10px] text-[var(--muted)]">
        AI answers can be wrong — call to confirm. Please don&apos;t type personal details.
      </p>
    </section>
  );
}
