"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";

// The same key as the current site's bubble, so closing one closes both for 90 days.
const KEY = "sponsor_bubble_closed";
const DELAY_MS = 6000;
const QUIET_MS = 90 * 86_400_000;

export function SponsorNudge({ hidden = false }: { hidden?: boolean }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { if (Date.now() - Number(localStorage.getItem(KEY) ?? 0) < QUIET_MS) return; } catch { /* storage is off: show it */ }
    const t = setTimeout(() => setShow(true), DELAY_MS);
    return () => clearTimeout(t);
  }, []);
  const close = () => {
    setShow(false);
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* it comes back next visit */ }
  };
  if (!show || hidden) return null;
  return (
    <aside className="bf-nudge" aria-label="For restaurant owners">
      <Link href="/v2/for-restaurants#pilot" onClick={close}>Want to be a sponsored restaurant? <b>Click here!</b></Link>
      <button type="button" onClick={close} aria-label="Close"><X size={16} aria-hidden="true" /></button>
    </aside>
  );
}
