import { Readable } from "node:stream";
import yazl from "yazl";
import { currentUser, galleryAccess } from "@/lib/auth";
import { all, one, type Gallery, type Media } from "@/lib/db";
import { allowVisitor } from "@/lib/limits";
import { cloudStream, filePath } from "@/lib/storage";
import { recordDownload } from "@/lib/visitors";

/** Streams the whole gallery as a ZIP, without building it on disk first. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const gallery = one<Gallery>("SELECT * FROM galleries WHERE slug = ?", (await params).slug);
  const access = gallery ? await galleryAccess(gallery) : "none";
  if (!gallery || !(access === "owner" || (access === "client" && gallery.allow_downloads))) return new Response("Not found", { status: 404 });

  if (!(await allowVisitor("zip", 30, 60))) return new Response("Too many downloads. Try again in an hour.", { status: 429 });
  await recordDownload(gallery, access === "owner" ? (await currentUser())?.id : undefined);
  const items = all<Media>("SELECT * FROM media WHERE gallery_id = ? AND status = 'ready' ORDER BY created_at, id", gallery.id);
  const zip = new yazl.ZipFile();
  const used = new Set<string>();
  for (const m of items) {
    const dot = m.filename.lastIndexOf(".");
    let name = m.filename;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${m.filename.slice(0, dot)} (${n})${m.filename.slice(dot)}`;
    used.add(name.toLowerCase());
    // Photos and videos are already compressed, so just store them.
    if (m.location === "cloud") {
      zip.addReadStreamLazy(name, { compress: false, size: m.size }, (done) => {
        cloudStream(m.id, "original").then((s) => done(null, s), (err) => done(err, null as never));
      });
    } else zip.addFile(filePath(m.id, "original"), name, { compress: false });
  }
  zip.end();
  const output = zip.outputStream as Readable;
  zip.on("error", (err: Error) => output.destroy(err));
  return new Response(Readable.toWeb(output) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${gallery.slug}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
