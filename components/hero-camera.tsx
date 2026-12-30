"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The 3D camera, which spins when the cursor comes near. The still photo is used instead when 3D isn't
 * available, or when someone has asked their device for less movement. With `still` it never moves.
 */
export function HeroCamera({ still = false }: { still?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [show, setShow] = useState<"loading" | "3d" | "photo">("loading");

  useEffect(() => {
    if (!still && matchMedia("(prefers-reduced-motion: reduce)").matches) return setShow("photo");
    if (!canvas.current?.clientWidth) return; // hidden on small screens
    let stop: (() => void) | undefined;
    let cancelled = false;
    // Lower down the page, wait until it is nearly in view, so the page itself opens quickly.
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      near.disconnect();
      load();
    }, { rootMargin: "300px" });
    const load = () => import("./camera-scene")
      .then(({ startCameraScene }) => {
        if (cancelled || !canvas.current) return;
        stop = startCameraScene(canvas.current, () => setShow("photo"), still);
        setShow("3d");
      })
      .catch(() => { if (!cancelled) setShow("photo"); });
    near.observe(canvas.current);
    return () => {
      near.disconnect();
      cancelled = true;
      stop?.();
    };
  }, [still]);

  if (show === "photo") return <img className="stage-art" src="/hero-camera.webp" width={736} height={1510} alt="" />;
  return <canvas ref={canvas} className="stage-3d" data-show={show} aria-hidden />;
}
