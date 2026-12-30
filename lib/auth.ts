import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cookieOptions, sha256 } from "./cookies";
import { appSecret, one, run, type Gallery, type Media, type User } from "./db";
import { visitorOf } from "./visitors";

const COOKIE = "session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;


export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  run("DELETE FROM sessions WHERE expires_at < ?", Date.now());
  run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", sha256(token), userId, Date.now() + SESSION_MS);
  (await cookies()).set(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS / 1000 });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) run("DELETE FROM sessions WHERE token_hash = ?", sha256(token));
  jar.delete(COOKIE);
}

export async function currentUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return undefined;
  return one<User>(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'`,
    sha256(token),
    Date.now(),
  );
}

export async function requireUser() {
  return (await currentUser()) ?? redirect("/login");
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}

export function ownedGallery(user: User, galleryId: string) {
  return one<Gallery>("SELECT * FROM galleries WHERE id = ? AND user_id = ?", galleryId, user.id);
}

export function ownedMedia(user: User, mediaId: string) {
  return one<Media>(
    "SELECT m.* FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE m.id = ? AND g.user_id = ?",
    mediaId,
    user.id,
  );
}

// Tied to the password hash, so changing the password locks everyone out again.
const accessToken = (g: Gallery) => createHmac("sha256", appSecret()).update(`${g.id}:${g.password_hash}`).digest("hex");

export async function grantGalleryAccess(g: Gallery) {
  (await cookies()).set(`g_${g.id}`, accessToken(g), { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 });
}

export type Access = "owner" | "client" | "locked" | "none";

/** The single rule for who may see a gallery. Pages and file routes both use it. */
export async function galleryAccess(g: Gallery): Promise<Access> {
  const user = await currentUser();
  if (user && (user.id === g.user_id || user.role === "admin")) return "owner";
  const owner = one<{ status: string }>("SELECT status FROM users WHERE id = ?", g.user_id);
  if (!g.published || owner?.status !== "active") return "none";
  const needs = await galleryNeeds(g);
  return needs.password || needs.email ? "locked" : "client";
}

/** What a client still has to type before the gallery opens. */
export async function galleryNeeds(g: Gallery) {
  const given = Buffer.from((await cookies()).get(`g_${g.id}`)?.value ?? "");
  const expected = Buffer.from(accessToken(g));
  return {
    password: !!g.password_hash && !(given.length === expected.length && timingSafeEqual(given, expected)),
    email: !!g.ask_email && !(await visitorOf(g.id))?.email,
  };
}

/** Rejects requests that another website makes using a signed-in person's cookies. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}
