"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** The browser's own modal: it traps focus, closes on Escape and returns focus afterwards. */
export function Dialog({ open, onClose, title, children, className = "" }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref} className={`bf-dialog ${className}`} aria-label={title} onClose={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }} // the backdrop
    >
      {open && (
        <div className="bf-dialog-body">
          <header>
            <h2>{title}</h2>
            <button type="button" className="bf-icon" onClick={onClose} aria-label="Close"><X size={20} aria-hidden="true" /></button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
