"use client";

import { useEffect, useState } from "react";

/** Appears once someone is well down a long page of pictures. */
export function BackToTop() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const look = () => setShow(scrollY > innerHeight);
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, []);
  if (!show) return null;
  return (
    <button
      type="button"
      className="to-top"
      aria-label="Back to top"
      onClick={() => scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 20V5M5 12l7-7 7 7" /></svg>
    </button>
  );
}
