"use client";

import { useState } from "react";

/** A still picture with a play button. The clip is only downloaded when someone presses play. */
export function PlayClip({ src, poster, label }: { src: string; poster: string; label: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <video src={src} poster={poster} autoPlay muted controls playsInline aria-label={label} />;
  return (
    <button className="clip-open" onClick={() => setOpen(true)} aria-label={`Play ${label}`}>
      <img src={poster} alt="" loading="lazy" />
      <span className="play"><svg width="22" height="24" viewBox="0 0 22 24" fill="currentColor" aria-hidden><path d="M0 0v24l22-12z" /></svg></span>
    </button>
  );
}
