import { buffer } from "node:stream/consumers";
import sharp from "sharp";
import { galleryAccess } from "@/lib/auth";
import { coverOf } from "@/lib/client-gallery";
import { one, type Gallery } from "@/lib/db";
import { focusOf } from "@/lib/design";
import { allowVisitor } from "@/lib/limits";
import { cloudStream, readFileStream } from "@/lib/storage";

const [W, H] = [1200, 630]; // the shape WhatsApp and others show

/** The picture shown when someone shares the link. Apps fetch it without logging in, so locked galleries have none. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const notFound = () => new Response("Not found", { status: 404 });
  const gallery = one<Gallery>("SELECT * FROM galleries WHERE slug = ?", (await params).slug);
  if (!gallery || !["client", "owner"].includes(await galleryAccess(gallery))) return notFound();
  if (!(await allowVisitor("cover", 120, 1))) return new Response("Too many requests", { status: 429 });
  const cover = coverOf(gallery);
  if (!cover) return notFound();
  const source = await buffer(cover.location === "cloud" ? await cloudStream(cover.id, "preview") : readFileStream(cover.id, "preview"));
  const { width = W, height = H } = await sharp(source).metadata();
  const focus = focusOf(gallery, cover.id);
  // Cut around the spot the photographer chose, staying inside the picture.
  const w = Math.max(1, Math.floor(Math.min(width, (height * W) / H) / focus.zoom));
  const h = Math.max(1, Math.min(height, Math.floor((w * H) / W)));
  const at = (percent: number, whole: number, part: number) => Math.round(Math.min(whole - part, Math.max(0, (whole * percent) / 100 - part / 2)));
  const picture = await sharp(source)
    .extract({ left: at(focus.x, width, w), top: at(focus.y, height, h), width: w, height: h })
    .resize(W, H, { fit: "cover" })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
  return new Response(new Uint8Array(picture), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
}