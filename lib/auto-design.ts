import { readFile } from "node:fs/promises";
import path from "node:path";
import * as ort from "onnxruntime-web";
import sharp from "sharp";
import type { Design, Focus } from "./design";

/*
 * Chooses a design from the cover photo, for the "Auto" button. Everything happens on this server.
 * Faces are found by shape (YuNet, from OpenCV, see models/README.md), so it works for every skin colour
 * and in coloured light. It only finds where faces are. It can't tell who anyone is.
 */

type Face = { score: number; x: number; y: number; w: number; h: number };
export type Suggestion = { design: Omit<Design, "grid">; focus: Focus; faces: number };

ort.env.wasm.numThreads = 1;
const SIZE = 640; // what the face finder was made for
let model: Promise<ort.InferenceSession> | undefined;
const finder = () => {
  model ??= readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), "models", "face-finder.onnx")).then((file) => ort.InferenceSession.create(file));
  model.catch(() => { model = undefined; }); // try again next time
  return model;
};

const overlap = (a: Face, b: Face) => {
  const both = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return both / (a.w * a.h + b.w * b.h - both);
};

/** Where the faces are, as parts of the picture's width and height, surest first. */
async function findFaces(picture: Buffer): Promise<Face[]> {
  const { data, info } = await sharp(picture).resize(SIZE, SIZE, { fit: "inside" }).flatten().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const dots = SIZE * SIZE;
  const input = new Float32Array(3 * dots); // blue, green, then red
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      for (let c = 0; c < 3; c++) input[(2 - c) * dots + y * SIZE + x] = data[(y * info.width + x) * info.channels + c];
    }
  }
  const found = await (await finder()).run({ input: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
  const read = (name: string) => found[name].data as Float32Array;
  const faces: Face[] = [];
  for (const step of [8, 16, 32]) {
    const [sure, there, box] = [read(`cls_${step}`), read(`obj_${step}`), read(`bbox_${step}`)];
    const across = SIZE / step;
    for (let i = 0; i < across * across; i++) {
      const score = Math.sqrt(Math.min(1, Math.max(0, sure[i])) * Math.min(1, Math.max(0, there[i])));
      if (score < 0.7) continue;
      const w = Math.exp(box[i * 4 + 2]) * step;
      const h = Math.exp(box[i * 4 + 3]) * step;
      const x = ((i % across) + box[i * 4]) * step - w / 2;
      const y = (Math.floor(i / across) + box[i * 4 + 1]) * step - h / 2;
      faces.push({ score, x: x / info.width, y: y / info.height, w: w / info.width, h: h / info.height });
    }
  }
  faces.sort((a, b) => b.score - a.score);
  return faces.filter((face, i) => !faces.slice(0, i).some((better) => overlap(face, better) > 0.3));
}

/** What the picture is like: how bright, how much of each colour, and where the detail is. */
async function readColours(picture: Buffer) {
  const w = 96;
  const { data, info } = await sharp(picture).resize(w).flatten().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const light = new Float32Array(w * info.height);
  const share = { red: 0, warm: 0, green: 0, blue: 0 };
  for (let i = 0; i < light.length; i++) {
    const [r, g, b] = [data[i * info.channels], data[i * info.channels + 1], data[i * info.channels + 2]];
    light[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const most = Math.max(r, g, b);
    const range = most - Math.min(r, g, b);
    if (range < 28 || range / most < 0.22) continue; // nearly grey
    const hue = (most === r ? ((g - b) / range + 6) % 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4) * 60;
    if (hue >= 55 && hue < 165) share.green++;
    else if (hue >= 165 && hue < 255) share.blue++;
    else if (hue >= 255 || hue < 10) share.red++; // purple and pink too
    else share.warm++;
  }
  for (const c of Object.keys(share) as (keyof typeof share)[]) share[c] /= light.length;
  const brightness = light.reduce((a, b) => a + b, 0) / light.length;
  // Without a face, aim at the middle of the detail, leaning towards the centre of the picture.
  let [total, sx, sy] = [0, 0, 0];
  for (let y = 1; y < info.height - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const [px, py] = [x / w, y / info.height];
      const detail = (Math.abs(light[i + 1] - light[i - 1]) + Math.abs(light[i + w] - light[i - w])) ** 2 * Math.exp(-(((px - 0.5) / 0.35) ** 2 + ((py - 0.45) / 0.35) ** 2) / 2);
      total += detail;
      sx += detail * px;
      sy += detail * py;
    }
  }
  return { brightness, share, detail: total ? { x: sx / total, y: sy / total } : { x: 0.5, y: 0.35 } };
}

/** `picture` can be a small copy. `width` and `ratio` are those of the photo itself. */
export async function suggestFrom(picture: Buffer, width: number, ratio: number): Promise<Suggestion> {
  const [all, { brightness, share, detail }] = await Promise.all([findFaces(picture), readColours(picture)]);
  // People in the background are much smaller than the ones the picture is about.
  const largest = Math.max(0, ...all.map((f) => f.w * f.h));
  const faces = all.filter((f) => f.w * f.h > largest * 0.3);

  // Everyone in the middle if a tall phone can show them all. If not, the largest face nearest the centre.
  let spot = detail;
  if (faces.length) {
    const [left, right] = [Math.min(...faces.map((f) => f.x)), Math.max(...faces.map((f) => f.x + f.w))];
    const [top, bottom] = [Math.min(...faces.map((f) => f.y)), Math.max(...faces.map((f) => f.y + f.h))];
    const shownOnPhone = 0.46 / ratio;
    const main = faces.reduce((a, b) => { const worth = (f: Face) => f.w * f.h * (1 - Math.abs(f.x + f.w / 2 - 0.5)); return worth(b) > worth(a) ? b : a; });
    spot = right - left < shownOnPhone * 0.95 ? { x: (left + right) / 2, y: (top + bottom) / 2 } : { x: main.x + main.w / 2, y: main.y + main.h / 2 };
  }
  const tallest = Math.max(0, ...faces.map((f) => f.h));
  const percent = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 10;
  const focus = { x: percent(spot.x), y: percent(spot.y), zoom: tallest > 0 && tallest < 0.08 ? 1.3 : 1 };

  // Skin and wood are brown in most photos, so warm colours count only when they fill the picture, and leaves count early.
  const strength = { red: share.red, green: share.green * 1.6, blue: share.blue, warm: share.warm > 0.5 ? share.warm * 0.6 : 0 };
  const strongest = (Object.keys(strength) as (keyof typeof strength)[]).reduce((a, b) => (strength[b] > strength[a] ? b : a));
  const color = strength[strongest] > 0.2 ? { red: "wine", warm: "wine", green: "green", blue: "navy" }[strongest] : brightness > 140 ? "white" : brightness < 80 ? "black" : "navy";
  // Tall photos lose the least beside the words, and small ones look sharper in a frame. A face low down must not end up under the words.
  const layout = ratio < 0.95 ? "split" : width < 1200 || spot.y > 0.62 ? "frame" : Math.abs(spot.x - 0.5) < 0.12 ? "centre" : "full";
  const type = color === "black" ? "bold" : color === "navy" ? "modern" : faces.length === 2 ? "romantic" : "classic";
  return { design: { layout, type, color }, focus, faces: faces.length };
}
