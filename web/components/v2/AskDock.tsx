"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageCircle, X } from "lucide-react";
import { CHAT_ENABLED, RestaurantChat } from "@/components/RestaurantChat";
import { useSearch } from "./url";

/**
 * The chat on every page of the current design: a button in the bottom corner that opens a panel.
 * With a restaurant on screen it asks about that one. Placed in app/(main)/layout.tsx.
 */
export function AskDock() {
  const pathname = usePathname();
  const search = useSearch();
  const place = pathname.match(/^\/restaurant\/([^/]+)/)?.[1]
    ?? new URLSearchParams(search ?? "").get("place") ?? undefined;

  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      // Typing straight away on a computer; on a phone, not until asked, so no keyboard jumps up.
      const wide = window.matchMedia("(min-width: 900px)").matches;
      (wide ? panel.current?.querySelector("input") : panel.current)?.focus({ preventScroll: true });
    } else if (wasOpen.current) {
      launcher.current?.focus({ preventScroll: true });
    }
  }, [open]);

  if (!CHAT_ENABLED) return null;

  return (
    <div className="bf-ask">
      {/* Kept mounted while closed: that keeps the conversation, and reads a restaurant's website ahead. */}
      <div
        ref={panel} id="bf-ask-panel" className="bf-ask-panel" role="dialog" aria-label="Chat" tabIndex={-1} hidden={!open}
        onKeyDown={e => {
          if (e.key !== "Escape") return;
          e.stopPropagation(); // so the restaurant behind stays open
          setOpen(false);
        }}
      >
        <button type="button" className="bf-icon bf-ask-close" onClick={() => setOpen(false)} aria-label="Close chat">
          <X size={20} aria-hidden="true" />
        </button>
        {place && <RestaurantChat key={place} placeId={place} name="this restaurant" />}
        <div hidden={!!place}><RestaurantChat /></div>
      </div>
      {!open && (
        <button
          ref={launcher} type="button" className="bf-ask-open" aria-haspopup="dialog" aria-controls="bf-ask-panel"
          aria-label={place ? "Ask about this restaurant" : "Ask about buffets"} onClick={() => setOpen(true)}
        >
          <MessageCircle size={20} aria-hidden="true" /> Ask
        </button>
      )}
    </div>
  );
}
