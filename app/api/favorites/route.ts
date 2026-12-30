import { currentUser, galleryAccess, sameOrigin } from "@/lib/auth";
import { one, run, type Gallery, type Media } from "@/lib/db";
import { allowVisitor } from "@/lib/limits";
import { rememberVisitor } from "@/lib/visitors";

/** A client likes a picture, or takes the like back. */
export async function POST(req: Request) {
  const fail = (status: number) => new Response(null, { status });
  if (!sameOrigin(req)) return fail(403);
  if (!(await allowVisitor("like", 200, 1))) return fail(429);
  const body = await req.json().catch(() => undefined);
  if (typeof body?.media !== "string" || typeof body.on !== "boolean") return fail(400);
  const media = one<Media>("SELECT * FROM media WHERE id = ? AND status = 'ready'", body.media);
  const gallery = media && one<Gallery>("SELECT * FROM galleries WHERE id = ?", media.gallery_id);
  if (!gallery) return fail(404);
  const access = await galleryAccess(gallery);
  if ((access !== "owner" && access !== "client") || !gallery.allow_favorites) return fail(404);
  const visitor = await rememberVisitor(gallery, { userId: access === "owner" ? (await currentUser())?.id : undefined });
  if (!visitor) return fail(429);
  if (body.on) run("INSERT OR IGNORE INTO favorites (visitor_id, media_id, created_at) VALUES (?, ?, ?)", visitor.id, media.id, Date.now());
  else run("DELETE FROM favorites WHERE visitor_id = ? AND media_id = ?", visitor.id, media.id);
  return new Response(null, { status: 204 });
}
