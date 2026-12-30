import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cookieOptions, sha256 } from "./cookies";
import { newId, one, run, type Gallery, type Media } from "./db";

/** One browser that opened a gallery. Likes and downloads belong to it. */
export type Visitor = { id: string; gallery_id: string; email: string | null; user_id: string | null; created_at: number };

const COOKIE = "visitor";
const MOST = 5000; // per gallery, so nobody can fill the database

const find = (galleryId: string, token: string) => one<Visitor>("SELECT * FROM visitors WHERE gallery_id = ? AND token_hash = ?", galleryId, sha256(token));

export async function visitorOf(galleryId: string) {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? find(galleryId, token) : undefined;
}

/** Finds this browser, or starts remembering it. Only actions and API routes can call this, because it sets a cookie. */
export async function rememberVisitor(gallery: Gallery, { email, userId }: { email?: string; userId?: string }) {
  const jar = await cookies();
  let token = jar.get(COOKIE)?.value;
  if (!token || token.length > 100) {
    token = randomBytes(24).toString("base64url");
    jar.set(COOKIE, token, { ...cookieOptions, maxAge: 365 * 24 * 60 * 60 });
  }
  if (!find(gallery.id, token)) {
    run(
      "INSERT OR IGNORE INTO visitors (id, gallery_id, token_hash, created_at) SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM visitors WHERE gallery_id = ?) < ?",
      newId(), gallery.id, sha256(token), Date.now(), gallery.id, MOST,
    );
  }
  run("UPDATE visitors SET email = COALESCE(?, email), user_id = COALESCE(?, user_id) WHERE gallery_id = ? AND token_hash = ?", email ?? null, userId ?? null, gallery.id, sha256(token));
  return find(gallery.id, token);
}

/** Leave `media` out for the whole gallery. Pressing twice within a minute counts once. */
export async function recordDownload(gallery: Gallery, userId: string | undefined, media?: Media) {
  const visitor = await rememberVisitor(gallery, { userId });
  if (!visitor) return;
  run(
    `INSERT INTO downloads (gallery_id, visitor_id, media_id, filename, created_at) SELECT $gallery, $visitor, $media, $name, $now
     WHERE NOT EXISTS (SELECT 1 FROM downloads WHERE visitor_id = $visitor AND media_id IS $media AND created_at > $now - 60000)`,
    { $gallery: gallery.id, $visitor: visitor.id, $media: media?.id ?? null, $name: media?.filename ?? null, $now: Date.now() },
  );
}
