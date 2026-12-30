import { currentUser, ownedGallery, sameOrigin } from "@/lib/auth";
import { fileType, formatBytes, MAX_FILE_SIZE } from "@/lib/config";
import { newId, run, storageUsed } from "@/lib/db";
import { mustConfirm } from "@/lib/email";
import { allow } from "@/lib/limits";
import { removeAbandonedUploads } from "@/lib/media";
import { getPlan, isOverdue, limitsOf } from "@/lib/plans";
import { createFile } from "@/lib/storage";

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Step 1 of an upload: announce the file. The bytes follow in chunks. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const user = await currentUser();
  if (!user) return fail(401, "Your session ended. Log in again.");
  const body = await req.json().catch(() => null);
  const filename = String(body?.filename ?? "").replace(/[\\/\x00-\x1f\x7f]/g, "_").slice(-200);
  const size = Number(body?.size);
  const gallery = ownedGallery(user, String(body?.galleryId ?? ""));
  if (!gallery) return fail(404, "Gallery not found.");
  if (mustConfirm(user)) return fail(403, "Confirm your email first. We sent you a link.");
  if (isOverdue(user)) return fail(402, `Your ${getPlan(user.plan).name} month has ended. Pay to upload again.`);
  const type = fileType(filename);
  if (!type) return fail(415, "Unsupported type. Use JPG, PNG, WebP, MP4, MOV or WebM.");
  if (!Number.isSafeInteger(size) || size <= 0) return fail(400, "This file is empty.");
  if (size > MAX_FILE_SIZE) return fail(413, `Files can be up to ${formatBytes(MAX_FILE_SIZE)}.`);

  if (!allow(`upload:${user.id}`, 6000, 60)) return fail(429, "That's a lot of files at once. Try again in an hour.");
  await removeAbandonedUploads();
  const id = newId();
  await createFile(id);
  // No await between the check and the insert, so parallel uploads can't overshoot the limit.
  if (storageUsed(user.id) + size > limitsOf(user).storage) return Response.json({ error: "Not enough storage left for this file.", full: true }, { status: 413 });
  run(
    "INSERT INTO media (id, gallery_id, kind, filename, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id, gallery.id, type.kind, filename, type.mime, size, Date.now(),
  );
  return Response.json({ id });
}
