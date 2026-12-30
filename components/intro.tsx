"use client";

import { useEffect, useState } from "react";
import { preload } from "react-dom";
import { APP_NAME } from "@/lib/config";

/** When the screen starts to open, in globals.css (.intro). */
const OPENS = 2300;
/** Forgotten when the site is closed or refreshed. */
let played = false;

/** Jumps ahead to the moment the screen opens. The headline waits for the same moment, so it jumps too. */
function skip() {
  const moving = document.getAnimations().filter((a) => a instanceof CSSAnimation && /^(intro|wave)/.test(a.animationName));
  const now = Math.max(0, ...moving.map((a) => Number(a.currentTime)));
  if (now < OPENS) for (const a of moving) a.currentTime = Number(a.currentTime) + OPENS - now;
}

/**
 * Plays each time the site is opened, but not when moving between its pages: the logo comes into focus, the company name follows, and the screen opens.
 * It is all in globals.css, so it plays and ends without waiting for any script.
 */
export function Intro() {
  const [again] = useState(() => played);
  preload("/logo.webp", { as: "image", crossOrigin: "anonymous", fetchPriority: "high" });
  useEffect(() => {
    played = true;
    const events = ["pointerdown", "keydown", "wheel", "touchmove"];
    const done = new AbortController();
    for (const e of events) addEventListener(e, () => { skip(); done.abort(); }, { passive: true, signal: done.signal });
    return () => done.abort();
  }, []);
  if (again) return null;
  return (
    <div className="intro">
      <div className="intro-mark" aria-hidden>
        <i /><i /><i /><i />
        <span className="intro-logo"><span className="logo" /></span>
        <span className="intro-name">{APP_NAME}</span>
      </div>
      <button type="button" className="intro-skip">Skip</button>
    </div>
  );
}