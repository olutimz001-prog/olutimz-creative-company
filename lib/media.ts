import sharp from "sharp";
import { all, one, run, type Media } from "./db";
import { filePath, removeCloudFiles, removeLocalFiles } from "./storage";
import { videoFormat } from "./video";

// Otherwise sharp keeps recent files open, and Windows then refuses to delete them.
sharp.cache(false);

/** Writes the small grid image and the larger viewing image. Returns the display size. */
export async function makeImages(mediaId: string, source: string) {
  // rotate() applies the camera's orientation flag.
  const preview = await sharp(source)
    .rotate()
    .resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toFile(filePath(mediaId, "preview"));
  await sharp(filePath(mediaId, "preview"))
    .resize(900, 900, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(filePath(mediaId, "thumb"));
  return { width: preview.width, height: preview.height };
}

/**
 * Checks a finished upload. Photos are ready at once; videos wait to be converted.
 * Deletes the file and returns false if it isn't valid. Call startJobs() afterwards.
 */
export async function finishUpload(media: Media) {
  try {
    if (media.kind === "photo") {
      // The name can say .jpg while the inside is something else, such as a drawing with code in it.
      if (!["jpeg", "png", "webp"].includes((await sharp(filePath(media.id, "original")).metadata()).format ?? "")) throw new Error("not a JPG, PNG or WebP photo");
      const { width, height } = await makeImages(media.id, filePath(media.id, "original"));
      run("UPDATE media SET status = 'ready', width = ?, height = ? WHERE id = ?", width, height, media.id);
    } else {
      if (!(await videoFormat(media.id))) throw new Error("not a video");
      run("UPDATE media SET status = 'processing' WHERE id = ?", media.id);
    }
    return true;
  } catch (err) {
    console.error(`Upload ${media.id} rejected:`, err);
    await deleteMedia(media.id);
    return false;
  }
}

export async function deleteMedia(id: string) {
  const media = one<Media>("SELECT * FROM media WHERE id = ?", id);
  run("UPDATE galleries SET cover_media_id = NULL WHERE cover_media_id = ?", id);
  run("DELETE FROM media WHERE id = ?", id);
  // The item is already gone for users, so a storage problem shouldn't fail the request.
  const report = (err: unknown) => console.error(`Could not remove files for ${id}:`, err);
  await removeLocalFiles(id).catch(report);
  if (media?.location === "cloud") await removeCloudFiles(id).catch(report);
}

export async function removeAbandonedUploads() {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const m of all<Media>("SELECT * FROM media WHERE status = 'uploading' AND created_at < ?", cutoff)) await deleteMedia(m.id);
}
