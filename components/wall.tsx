"use client";

import { useEffect, useRef, useState } from "react";

export type WallItem = { id: string; kind: "photo" | "video"; name: string; ratio: number; hasImage: boolean };

const HEART = "M12 20.5S3.500 15.500 3.500 9.300A4.800 4.800 0 0 1 12 6.300a4.800 4.800 0 0 1 8.500 3c0 6.200-8.500 11.200-8.500 11.200Z";

const Icon = ({ d }: { d: string }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

/** The client's grid of photos and videos, with a full-screen viewer. */
export function Wall({ items: everything, canDownload, canLike, liked: likedBefore, sharp }: {
  items: WallItem[];
  canDownload: boolean;
  canLike: boolean;
  liked: string[]; // what this client liked on earlier visits
  sharp: boolean;
}) {
  const [kind, setKind] = useState<"all" | "liked" | WallItem["kind"]>("all");
  const [liked, setLiked] = useState(new Set(likedBefore));
  const [problem, setProblem] = useState("");
  const items = kind === "all" ? everything : kind === "liked" ? everything.filter((m) => liked.has(m.id)) : everything.filter((m) => m.kind === kind);
  const mixed = new Set(everything.map((m) => m.kind)).size > 1;
  const [from, setFrom] = useState(0); // which side the next picture slides in from
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const current = index === null ? undefined : items[index];
  const open = current !== undefined;

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const set = (id: string, on: boolean) =>
    setLiked((now) => {
      const next = new Set(now);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /** The heart changes at once, and changes back if it couldn't be saved. */
  async function like(id: string) {
    const on = !liked.has(id);
    set(id, on);
    setProblem("");
    // A picture that leaves the favourites can't stay open in the viewer.
    if (kind === "liked" && !on) setIndex(null);
    const saved = await fetch("/api/favorites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ media: id, on }) }).then((res) => res.ok, () => false);
    if (saved) return;
    set(id, !on);
    setProblem("That didn't save. Check your internet and try again.");
  }

  const step = (by: number) => {
    setFrom(by);
    setIndex((i) => (i === null ? i : (i + by + items.length) % items.length));
  };

  return (
    <>
      <div className="wall-head">
        {(mixed || canLike) && (
          <div className="filter" role="group" aria-label="Show">
            {([["all", "All"], ...(mixed ? [["photo", "Photos"], ["video", "Videos"]] as const : []), ...(canLike ? [["liked", `Favourites${liked.size ? ` ${liked.size}` : ""}`]] as const : [])] as const).map(([k, label]) => (
              <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{label}</button>
            ))}
          </div>
        )}
      </div>
      <p role="status" className="wall-note">{problem || (kind === "liked" && items.length === 0 && "Press the heart on a picture to keep it here. Your photographer sees your favourites too.")}</p>
      <div className="wall">
        {items.map((item, i) => (
          <div key={item.id} className="tile-box" style={{ "--ratio": item.ratio } as React.CSSProperties}>
            <button
              className="tile"
              aria-label={`${item.kind === "video" ? "Play video" : "View photo"} ${i + 1}: ${item.name}`}
              onClick={() => { setFrom(0); setIndex(i); }}
            >
              {item.hasImage && <img src={`/api/files/${item.id}?v=${sharp ? "preview" : "thumb"}`} alt="" loading="lazy" />}
              {item.kind === "video" && (
                <span className="play"><svg width="22" height="24" viewBox="0 0 22 24" fill="currentColor" aria-hidden><path d="M0 0v24l22-12z" /></svg></span>
              )}
            </button>
            {canLike && <button className="heart" aria-pressed={liked.has(item.id)} aria-label={`Favourite ${item.name}`} onClick={() => like(item.id)}><Icon d={HEART} /></button>}
            {canDownload && <a className="tile-save" href={`/api/files/${item.id}?download=1`} aria-label={`Download ${item.name}`}><Icon d="M12 4v11M7 11l5 5 5-5M5 20h14" /></a>}
          </div>
        ))}
      </div>

      {current && (
        <dialog
          ref={dialog}
          className="viewer"
          aria-label="Viewer"
          onClose={() => setIndex(null)}
          onKeyDown={(e) => {
            // Arrow keys seek inside a focused video, so leave those alone.
            if (e.target instanceof HTMLVideoElement) return;
            if (e.key === "ArrowRight") step(1);
            if (e.key === "ArrowLeft") step(-1);
          }}
        >
          <header>
            <span>{index! + 1} of {items.length}</span>
            {canLike && <button className="heart" aria-pressed={liked.has(current.id)} aria-label={`Favourite ${current.name}`} onClick={() => like(current.id)}><Icon d={HEART} /></button>}
            {canDownload && <a className="button" href={`/api/files/${current.id}?download=1`}>Download</a>}
            <button className="button" onClick={() => dialog.current?.close()}>Close</button>
          </header>
          <div
            className="stage"
            style={{ "--from": from } as React.CSSProperties}
            onTouchStart={(e) => { touch.current = e.touches.length === 1 && !(e.target instanceof HTMLVideoElement) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
            onTouchEnd={(e) => {
              if (!touch.current || items.length < 2) return;
              const dx = e.changedTouches[0].clientX - touch.current.x;
              const dy = e.changedTouches[0].clientY - touch.current.y;
              if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
            }}
          >
            {current.kind === "video" ? (
              <video
                key={current.id}
                src={`/api/files/${current.id}?v=video`}
                poster={current.hasImage ? `/api/files/${current.id}?v=preview` : undefined}
                controls
                autoPlay
                playsInline
                controlsList={canDownload ? undefined : "nodownload"}
              />
            ) : (
              <img key={current.id} src={`/api/files/${current.id}?v=preview`} alt={current.name} />
            )}
            {items.length > 1 && (
              <>
                <button className="nav prev" aria-label="Previous" onClick={() => step(-1)}><Icon d="M15 5l-7 7 7 7" /></button>
                <button className="nav next" aria-label="Next" onClick={() => step(1)}><Icon d="M9 5l7 7-7 7" /></button>
              </>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
