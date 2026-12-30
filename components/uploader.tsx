"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { CHUNK_SIZE, FILE_TYPES, formatBytes } from "@/lib/config";

type Item = { key: number; name: string; size: number; sent: number; state: "waiting" | "sending" | "done" | "failed"; note?: string; full?: boolean };

const PARALLEL = 3;
const ACCEPT = Object.keys(FILE_TYPES).map((e) => `.${e}`).join(",");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Rejected extends Error {
  constructor(message: string, readonly full = false) {
    super(message);
  }
}

async function send(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  // 400, 409 and server errors are worth retrying; the rest are final.
  if (!res.ok && ![400, 409].includes(res.status) && res.status < 500) throw new Rejected(body.error ?? "Upload failed.", body.full);
  if (!res.ok) throw new Error(body.error ?? "Upload failed.");
  return body;
}

/**
 * An empty gallery shows one big box for adding files. As soon as something is chosen, the box makes way
 * for a small "Add more" tile beside the pictures, which are passed in as `children`.
 */
export function Uploader({ galleryId, hasFiles, note, children }: { galleryId: string; hasFiles: boolean; note?: React.ReactNode; children?: React.ReactNode }) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [refreshing, startRefresh] = useTransition();
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(false);
  const queue = useRef<{ key: number; file: File }[]>([]);
  const running = useRef(0);
  const nextKey = useRef(0);
  const active = items.some((i) => i.state === "waiting" || i.state === "sending");

  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [active]);

  const patch = (key: number, change: Partial<Item>) =>
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...change } : i)));

  async function upload(key: number, file: File) {
    patch(key, { state: "sending" });
    const { id } = await send("/api/uploads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ galleryId, filename: file.name, size: file.size }),
    });
    let offset = 0;
    let ready = false;
    let failures = 0;
    while (!ready) {
      try {
        const result = await send(`/api/uploads/${id}?offset=${offset}`, { method: "PUT", body: file.slice(offset, offset + CHUNK_SIZE) });
        ({ offset, ready } = result);
        failures = 0;
        patch(key, { sent: offset, note: undefined });
      } catch (err) {
        if (err instanceof Rejected || ++failures > 8) throw err;
        patch(key, { note: "Connection problem, retrying…" });
        await wait(Math.min(1000 * 2 ** failures, 30_000));
        // Ask the server how much arrived and continue from there.
        const status = await send(`/api/uploads/${id}`).catch((e) => { if (e instanceof Rejected) throw e; });
        if (status) ({ offset, ready } = status);
      }
    }
    patch(key, { state: "done", sent: file.size, note: undefined });
  }

  async function work() {
    if (running.current >= PARALLEL) return;
    running.current++;
    for (let job = queue.current.shift(); job; job = queue.current.shift()) {
      const { key, file } = job;
      try {
        await upload(key, file);
        startRefresh(() => router.refresh());
      } catch (err) {
        patch(key, { state: "failed", note: err instanceof Error ? err.message : "Upload failed.", full: err instanceof Rejected && err.full });
      }
    }
    running.current--;
  }

  function add(files: Iterable<File>) {
    const jobs = Array.from(files, (file) => ({ key: nextKey.current++, file }));
    setItems((all) => [
      ...all.filter((i) => i.state !== "done" || i.note),
      ...jobs.map(({ key, file }) => ({ key, name: file.name, size: file.size, sent: 0, state: "waiting" as const })),
    ]);
    queue.current.push(...jobs);
    for (let i = 0; i < PARALLEL; i++) void work();
  }

  const done = items.filter((i) => i.state === "done").length;
  const full = items.filter((i) => i.full).length;
  const visible = items.filter((i) => i.state !== "done" || i.note);
  const empty = !hasFiles && !active && !refreshing;
  const choose = () => picker.current?.click();
  const dropping = {
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); },
  };

  return (
    <>
      <input ref={picker} type="file" multiple accept={ACCEPT} hidden onChange={(e) => { add(e.target.files ?? []); e.target.value = ""; }} />
      {empty && (
        <div className={`drop${over ? " over" : ""}`} {...dropping}>
          <svg width="44" height="44" viewBox="0 0 44 44" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="9" width="36" height="28" rx="5" /><path d="M22 30V17M16 22l6-6 6 6" /></svg>
          <h2>Drop your shoot here</h2>
          <button type="button" className="button primary" onClick={choose}>Choose photos and videos</button>
          <p className="small muted">JPG, PNG, WebP, MP4, MOV and WebM, up to 10 GB each.</p>
        </div>
      )}
      {items.length > 0 && (
        <section className="stack" aria-label="Upload">
          <p role="status" className="small muted">
            {items.length > 0 && (active ? `${done} of ${items.length} uploaded. Keep this page open.` : `${done} of ${items.length} uploaded.`)}
          </p>
          {full > 0 && !active && (
            <div className="panel stack stopped" role="alert">
              <h2>Your storage is full</h2>
              <p>{full === 1 ? "1 file didn't fit." : `${full} files didn't fit.`} Choose a bigger plan, or delete something you no longer need. Then add {full === 1 ? "it" : "them"} again.</p>
              <Link href="/pricing" className="button primary">See bigger plans</Link>
            </div>
          )}
          {visible.length > 0 && (
            <ul className="uploads">
              {visible.map((i) => (
                <li key={i.key}>
                  <div className="row">
                    <span className="name">{i.name}</span>
                    <span className="muted">{formatBytes(i.size)}</span>
                  </div>
                  {i.state === "sending" && <div className="meter"><span style={{ width: `${(i.sent / i.size) * 100}%` }} /></div>}
                  {i.note && <span className={i.state === "failed" ? "error" : "muted"}>{i.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {note}
      {!empty && (
        <section className="items" aria-label="Photos and videos" {...dropping}>
          <button type="button" className={`add-more${over ? " over" : ""}`} onClick={choose}>
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
            Add more
          </button>
          {children}
        </section>
      )}
    </>
  );
}
