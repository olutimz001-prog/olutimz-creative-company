"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The silent video behind the home page's opening words. The still picture shows until the video
 * is ready, and stays for people who asked their device for less movement or to save data.
 */
export function HeroVideo() {
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<string>();
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setSrc(matchMedia("(max-width: 700px)").matches ? "/hero-phone.mp4" : "/hero.mp4");
  }, []);

  return (
    <>
      <div className="hero-media" aria-hidden>
        <img src="/hero.webp" alt="" fetchPriority="high" />
        {src && <video ref={video} src={src} autoPlay muted loop playsInline onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />}
      </div>
      {src && (
        <button className="hero-pause" aria-label={playing ? "Pause background video" : "Play background video"} onClick={() => (playing ? video.current?.pause() : video.current?.play())}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden><path d={playing ? "M3 2h3.500v12H3zM9.500 2H13v12H9.500z" : "M4 2v12l9-6z"} /></svg>
        </button>
      )}
    </>
  );
}
