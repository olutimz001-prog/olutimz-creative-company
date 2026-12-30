/** How a gallery looks to clients. The first choice in each list is the standard one. The looks are in app/globals.css. */
export const DESIGN = {
  layout: { full: "Full photo", centre: "Centred", frame: "Framed", split: "Side by side" },
  type: { modern: "Modern", classic: "Classic", romantic: "Romantic", bold: "Bold" },
  color: { navy: "Navy", black: "Black", white: "White", green: "Green", wine: "Wine" },
  grid: { rows: "Rows", squares: "Squares", large: "Large" },
} as const;

export type Part = keyof typeof DESIGN;
export type Design = Record<Part, string>;
export const PARTS = Object.keys(DESIGN) as Part[];

/** Keeps only known choices, so nothing else can reach the page. */
export const cleanDesign = (chosen: Partial<Record<Part, unknown>>) =>
  Object.fromEntries(PARTS.map((part) => {
    const value = chosen[part];
    return [part, typeof value === "string" && Object.hasOwn(DESIGN[part], value) ? value : Object.keys(DESIGN[part])[0]];
  })) as Design;

export const designOf = (gallery: { design: string }) => cleanDesign(gallery.design ? JSON.parse(gallery.design) : {});

/** The spot in the cover photo to keep in the middle, in percent from the left and top, and how far to zoom in. */
export type Focus = { x: number; y: number; zoom: number };
export const FOCUS: Focus = { x: 50, y: 35, zoom: 1 };
export const MOST_ZOOM = 2.5;

export function cleanFocus(given: Partial<Record<keyof Focus, unknown>>): Focus {
  const between = (value: unknown, low: number, high: number, usual: number) =>
    value === null || value === "" || !Number.isFinite(Number(value)) ? usual : Math.min(high, Math.max(low, Number(value)));
  return { x: between(given.x, 0, 100, FOCUS.x), y: between(given.y, 0, 100, FOCUS.y), zoom: between(given.zoom, 1, MOST_ZOOM, FOCUS.zoom) };
}

/** The saved spot belongs to one photo, so a new cover starts from the usual place. */
export function focusOf(gallery: { design: string }, coverId: string | null | undefined) {
  const saved = gallery.design ? JSON.parse(gallery.design).focus : undefined;
  return saved && saved.media === coverId ? cleanFocus(saved) : FOCUS;
}

/** Read by .cover-photo in app/globals.css. */
export const focusStyle = (f: Focus, ratio: number) => ({ "--x": f.x / 100, "--y": f.y / 100, "--zoom": f.zoom, "--ratio": ratio });

/** Put these on the element with the class "client". */
export const designData = (d: Design) => ({ "data-layout": d.layout, "data-type": d.type, "data-color": d.color, "data-grid": d.grid });
