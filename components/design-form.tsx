"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { StateForm } from "@/components/forms";
import { suggestDesign, type FormState } from "@/lib/actions";
import { cleanDesign, cleanFocus, DESIGN, FOCUS, focusStyle, MOST_ZOOM, PARTS, type Design, type Focus, type Part } from "@/lib/design";

type Picture = { id: string; name: string; ratio: number };
type Look = { design: Design; picture?: Picture; focus: Focus };

const LABELS: Record<Part, string> = { layout: "Template", type: "Lettering", color: "Colour", grid: "Photo grid" };

/** Small drawings of each template and grid: [x, y, width, height, is it a photo?] */
const SKETCHES: Record<string, [number, number, number, number, boolean?][]> = {
  full: [[0, 0, 60, 40, true], [5, 28, 24, 4], [5, 34, 14, 2]],
  centre: [[0, 0, 60, 40, true], [18, 28, 24, 4], [23, 34, 14, 2]],
  frame: [[5, 4, 50, 23, true], [18, 30, 24, 4], [23, 36, 14, 2]],
  split: [[30, 0, 30, 40, true], [5, 16, 20, 4], [9, 22, 12, 2]],
  rows: [[4, 4, 30, 15, true], [36, 4, 20, 15, true], [4, 21, 18, 15, true], [24, 21, 32, 15, true]],
  squares: [0, 1, 2, 3, 4, 5].map((i) => [7 + (i % 3) * 16, 4 + Math.floor(i / 3) * 16, 14, 14, true]),
  large: [[12, 3, 36, 22, true], [12, 28, 36, 12, true]],
};

const Sketch = ({ name }: { name: string }) => (
  <svg viewBox="0 0 60 40" className="sketch" aria-hidden>
    {SKETCHES[name].map(([x, y, w, h, photo], i) => <rect key={i} x={x} y={y} width={w} height={h} className={photo ? "photo" : "words"} />)}
  </svg>
);

/** A real page of the gallery, shrunk to fit. Choices are tried on it before they are saved. */
function Preview({ src, look, phone, title }: { src: string; look: Look; phone: boolean; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, height] = phone ? [390, 780] : [1280, 760];
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [width]);

  const dress = () => {
    const page = frame.current?.contentDocument?.querySelector<HTMLElement>(".client");
    if (!page) return;
    for (const part of PARTS) if (page.dataset[part] !== look.design[part]) page.dataset[part] = look.design[part];
    const cover = page.querySelector<HTMLElement>(".cover-photo");
    const photo = cover?.querySelector("img");
    if (!cover || !photo || !look.picture) return;
    for (const [name, value] of Object.entries(focusStyle(look.focus, look.picture.ratio))) cover.style.setProperty(name, String(value));
    const wanted = `/api/files/${look.picture.id}?v=preview`;
    if (photo.getAttribute("src") !== wanted) photo.src = wanted;
  };
  useEffect(dress);

  return (
    <div ref={box} className={phone ? "preview phone" : "preview"} style={{ height: height * scale }}>
      <iframe ref={frame} src={src} onLoad={dress} title={title} inert style={{ width, height, scale: String(scale) }} />
    </div>
  );
}

/** The whole cover photo, with a dot to drag onto a face. The sliders under it do the same from a keyboard. */
function FocusPicker({ picture, focus, change }: { picture: Picture; focus: Focus; change: (f: Focus) => void }) {
  const place = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const percent = (n: number) => Math.round(Math.min(100, Math.max(0, n * 100)) * 10) / 10;
    change({ ...focus, x: percent((e.clientX - box.left) / box.width), y: percent((e.clientY - box.top) / box.height) });
  };
  return (
    <fieldset>
      <legend>Photo position</legend>
      <p className="small muted">Drag the dot onto the face or the part you want in the centre.</p>
      <div
        className="focus"
        style={{ aspectRatio: picture.ratio, maxWidth: `${picture.ratio * 320}px` }}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); place(e); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) place(e); }}
      >
        <img src={`/api/files/${picture.id}?v=thumb`} alt="" draggable={false} />
        <span className="dot" style={{ left: `${focus.x}%`, top: `${focus.y}%` }} />
        <input type="range" name="x" min={0} max={100} step="any" value={focus.x} readOnly aria-label="Left to right" onKeyDown={(e) => nudge(e, (by) => change(cleanFocus({ ...focus, x: focus.x + by })))} />
        <input type="range" name="y" min={0} max={100} step="any" value={focus.y} readOnly aria-label="Top to bottom" onKeyDown={(e) => nudge(e, (by) => change(cleanFocus({ ...focus, y: focus.y + by })))} />
      </div>
      <label className="zoom">
        Zoom
        <input type="range" name="zoom" min={1} max={MOST_ZOOM} step={0.05} value={focus.zoom} onChange={(e) => change({ ...focus, zoom: Number(e.target.value) })} />
      </label>
      <button type="button" className="link-button" onClick={() => change(FOCUS)}>Put it back</button>
    </fieldset>
  );
}

function nudge(e: React.KeyboardEvent, move: (by: number) => void) {
  const by = { ArrowRight: 2, ArrowDown: 2, ArrowLeft: -2, ArrowUp: -2 }[e.key];
  if (!by) return;
  e.preventDefault();
  move(by);
}

export function DesignForm({ action, title, link, design, cover, focus, pictures }: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  title: string;
  link: string;
  design: Design;
  cover: string;
  focus: Focus;
  pictures: Picture[];
}) {
  const [look, setLook] = useState<Look>({ design, focus, picture: pictures.find((p) => p.id === cover) });
  const [phone, setPhone] = useState(false);
  const [thinking, startThinking] = useTransition();
  const [told, setTold] = useState<{ text: string; bad?: boolean }>();

  function auto() {
    const picture = look.picture;
    if (!picture || thinking) return;
    setTold(undefined);
    startThinking(async () => {
      const found = await suggestDesign(picture.id).catch(() => ({ error: "Connection problem. Check your internet and try again." }));
      if ("error" in found) return setTold({ text: found.error, bad: true });
      const design = cleanDesign(found.design);
      // Another cover may have been picked while waiting.
      setLook((now) => (now.picture?.id === picture.id ? { ...now, design: { ...design, grid: now.design.grid }, focus: cleanFocus(found.focus) } : now));
      const names = `${DESIGN.layout[design.layout as keyof typeof DESIGN.layout]}, ${DESIGN.type[design.type as keyof typeof DESIGN.type]} and ${DESIGN.color[design.color as keyof typeof DESIGN.color]}`;
      setTold({ text: `Auto chose ${names}, and ${found.faces ? "put the dot on the face" : "put the dot on the main part of the photo"}. Change anything you like, then save.` });
    });
  }

  return (
    <div className="design">
      <div
        className="panel"
        onChange={(e) => {
          const { name, value } = e.target as unknown as HTMLInputElement;
          if (name === "cover" || name in DESIGN) setTold(undefined);
          if (name === "cover") setLook((now) => ({ ...now, picture: pictures.find((p) => p.id === value), focus: FOCUS }));
          else if (name in DESIGN) setLook((now) => ({ ...now, design: cleanDesign({ ...now.design, [name]: value }) }));
        }}
      >
        <StateForm action={action} submit="Save design">
          <fieldset>
            <legend>Cover photo</legend>
            {pictures.length === 0 ? <p className="muted">Upload a photo first, then pick your cover here.</p> : (
              <div className="covers">
                {pictures.map((p) => (
                  <label key={p.id} className="choice" title={p.name}>
                    <input type="radio" name="cover" value={p.id} defaultChecked={p.id === cover} aria-label={p.name} />
                    <img src={`/api/files/${p.id}?v=thumb`} alt="" loading="lazy" />
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          {look.picture && (
            <div className="auto">
              <div>
                <p><strong>Not sure what to choose?</strong> Auto looks at your cover and picks the position, template, lettering and colour.</p>
                <button type="button" className="button" onClick={auto} disabled={thinking}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M11 3l1.900 5.600L18.500 10.500l-5.600 1.900L11 18l-1.900-5.600L3.500 10.500l5.600-1.900zM19 15l.9 2.600 2.600.9-2.600.9L19 22l-.9-2.600-2.600-.9 2.600-.9z" /></svg>
                  {thinking ? "Looking at your photo…" : "Auto"}
                </button>
              </div>
              <p role="status" className={told?.bad ? "small error" : "small"}>{told?.text}</p>
            </div>
          )}
          {look.picture && <FocusPicker picture={look.picture} focus={look.focus} change={(focus) => setLook((now) => ({ ...now, focus }))} />}
          {PARTS.map((part) => (
            <fieldset key={part}>
              <legend>{LABELS[part]}</legend>
              <div className={`choices ${part}`}>
                {Object.entries(DESIGN[part]).map(([value, name]) => (
                  <label key={value} className="choice">
                    <input type="radio" name={part} value={value} checked={look.design[part] === value} readOnly />
                    {part === "type" ? <span className="sample client-type" data-type={value} aria-hidden>{title}</span>
                      : part === "color" ? <span className="swatch" data-color={value} aria-hidden />
                      : <Sketch name={value} />}
                    <span>{name}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </StateForm>
      </div>
      <section className="try" aria-label="Preview">
        <div className="row between">
          <h2>Preview</h2>
          <div className="filter" role="group" aria-label="Preview size">
            <button type="button" aria-pressed={!phone} onClick={() => setPhone(false)}>Computer</button>
            <button type="button" aria-pressed={phone} onClick={() => setPhone(true)}>Phone</button>
          </div>
        </div>
        <Preview src={`${link}?preview=1`} look={look} phone={phone} title="Your cover" />
        {pictures.length > 0 && <Preview src={`${link}/all?preview=1`} look={look} phone={phone} title="Your photo grid" />}
      </section>
    </div>
  );
}
