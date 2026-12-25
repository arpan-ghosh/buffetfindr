"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Store, X } from "lucide-react";

const KEY = "sponsor_bubble_closed";
const DELAY_MS = 6000;
const QUIET_MS = 90 * 86_400_000;

function closedRecently(): boolean {
  try { return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < QUIET_MS; } catch { return false; }
}

/** Small invitation for restaurant owners. Closing or following it hides it for 90 days. */
export function SponsorBubble({ className = "fixed bottom-4 right-4 z-20", hidden = false }: { className?: string; hidden?: boolean }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (closedRecently()) return;
    const t = setTimeout(() => setShow(true), DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  const close = () => {
    setShow(false);
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* it just comes back next visit */ }
  };

  return (
    <AnimatePresence>
      {show && !hidden && (
        <motion.aside
          aria-label="For restaurant owners"
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.25 }}
          className={`${className} flex items-center rounded-full border border-[var(--border)] bg-white py-1 pl-3 pr-1 shadow-lg`}
        >
          <Link href="/for-restaurants#pilot" onClick={close} className="flex items-center gap-2 py-1 text-xs leading-tight text-[var(--text)]">
            <Store size={16} className="flex-shrink-0 text-brand-500" aria-hidden="true" />
            <span>Want to be a sponsored restaurant? <span className="whitespace-nowrap font-semibold text-brand-600 underline">Click here!</span></span>
          </Link>
          <button type="button" onClick={close} aria-label="Close" className="ml-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-black/5">
            <X size={14} />
          </button>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
