"use client";

import { useEffect, useState } from "react";

/** Opens the menu on phones. On wider screens it is hidden, because the links are always in view. */
export function MenuButton() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!(e instanceof KeyboardEvent) || e.key === "Escape") setOpen(false); };
    addEventListener("click", close);
    addEventListener("keydown", close);
    return () => {
      removeEventListener("click", close);
      removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <button type="button" className="menu-button" aria-expanded={open} aria-label="Menu" onClick={(e) => { e.stopPropagation(); setOpen(!open); }}>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d={open ? "M5 5l14 14M19 5L5 19" : "M3 7h18M3 12h18M3 17h18"} /></svg>
    </button>
  );
}