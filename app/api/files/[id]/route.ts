import { Readable } from "node:stream";
import { currentUser, galleryAccess } from "@/lib/auth";
import { one, type Gallery, type Media } from "@/lib/db";
import { cloudUrl, fileSize, readFileStream, type Variant } from "@/lib/storage";
import { recordDownload } from "@/lib/visitors";

/** Serves photos and videos. Supports ranges, which video seeking and iPhones need. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const notFound = () => new Response("Not found", { status: 404 });
  const query = new URL(req.url).searchParams;
  const media = one<Media>("SELECT * FROM media WHERE id = ? AND status = 'ready'", (await params).id);
  if (!media) return notFound();
  const gallery = one<Gallery>("SELECT * FROM galleries WHERE id = ?", media.gallery_id)!;
  const access = await galleryAccess(gallery);
  if (access !== "owner" && access !== "client") return notFound();

  const download = query.has("download");
  const v = query.get("v");
  const variant: Variant = !download && (v === "thumb" || v === "preview" || v === "video") ? v : "original";
  // With downloads off, clients only get the viewing versions.
  if (access === "client" && !gallery.allow_downloads && variant === "original") return notFound();
  if (media.kind === "photo" ? variant === "video" : !media.has_poster && (variant === "thumb" || variant === "preview")) return notFound();

  // A browser that resumes a download asks for a later part of the file; that is still the same download.
  if (download && /^(bytes=0-.*)?$/.test(req.headers.get("range") ?? "")) await recordDownload(gallery, access === "owner" ? (await currentUser())?.id : undefined, media);

  const encoded = encodeURIComponent(media.filename).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
  const disposition = download ? `attachment; filename*=UTF-8''${encoded}` : undefined;
  // Short, so that locking a gallery takes effect soon.
  const cache = "private, max-age=300";

  if (media.location === "cloud") {
    return new Response(null, { status: 302, headers: { Location: await cloudUrl(media.id, variant, disposition), "Cache-Control": cache } });
  }

  const size = await fileSize(media.id, variant);
  if (size === undefined) return notFound();
  const headers = new Headers({
    "Content-Type": variant === "original" ? media.mime : variant === "video" ? "video/mp4" : "image/webp",
    "Accept-Ranges": "bytes",
    "Cache-Control": cache,
    "X-Content-Type-Options": "nosniff",
  });
  if (disposition) headers.set("Content-Disposition", disposition);

  let range: { start: number; end: number } | undefined;
  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (match && (match[1] || match[2])) {
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    range = { start, end };
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  headers.set("Content-Length", String(range ? range.end - range.start + 1 : size));
  const stream = Readable.toWeb(readFileStream(media.id, variant, range)) as ReadableStream;
  return new Response(stream, { status: range ? 206 : 200, headers });
}
