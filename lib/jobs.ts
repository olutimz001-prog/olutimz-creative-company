import { rm } from "node:fs/promises";
import { all, one, run, videoSecondsUsed, type Media, type User } from "./db";
import { makeImages } from "./media";
import { limitsOf } from "./plans";
import { cloudEnabled, copyToCloud, fileSize, removeCloudFiles, removeLocalFiles } from "./storage";
import { BadVideo, convertVideo } from "./video";

/*
 * Background work: converting videos, then moving finished files to the cloud.
 * One item at a time, since a conversion uses most of the computer. The database
 * is the queue, so nothing is lost if the server restarts.
 */

const RETRY_MS = 60_000;
const state = globalThis as unknown as { __jobs?: { running: boolean; again: boolean; timer?: NodeJS.Timeout } };
const jobs = (state.__jobs ??= { running: false, again: false });

const pending = () =>
  all<Media>(
    `SELECT * FROM media WHERE status = 'processing' OR (? AND status = 'ready' AND location = 'local') ORDER BY status = 'ready', created_at`,
    cloudEnabled ? 1 : 0,
  );

export function startJobs() {
  jobs.again = true;
  if (!jobs.running) void loop();
}

async function loop() {
  jobs.running = true;
  clearTimeout(jobs.timer);
  const failed = new Set<string>();
  try {
    while (true) {
      jobs.again = false;
      const media = pending().find((m) => !failed.has(m.id));
      if (!media) {
        if (jobs.again) continue;
        break;
      }
      try {
        await work(media);
      } catch (err) {
        // Not the file's fault (cloud unreachable, disk full): keep it and try again later.
        console.error(`Processing ${media.id} failed, will retry:`, err);
        failed.add(media.id);
      }
    }
  } catch (err) {
    console.error("Background work stopped, will retry:", err);
    failed.add("");
  } finally {
    jobs.running = false;
    if (failed.size) (jobs.timer = setTimeout(startJobs, RETRY_MS)).unref();
  }
}

const exists = (id: string) => one("SELECT 1 AS x FROM media WHERE id = ?", id) !== undefined;

async function work(media: Media) {
  // A restart may land between converting and moving, so skip whatever is already done.
  if (media.status === "processing" && (media.duration === null || (await fileSize(media.id, "video")) === undefined)) {
    const user = one<User>("SELECT u.* FROM users u JOIN galleries g ON g.user_id = u.id WHERE g.id = ?", media.gallery_id);
    if (!user) return;
    const limits = limitsOf(user);
    try {
      const { seconds, frame } = await convertVideo(media.id, limits.maxVideo, Math.max(0, limits.videoMinutes * 60 - videoSecondsUsed(user.id)));
      const size = await makeImages(media.id, frame).catch(() => undefined);
      await rm(frame, { force: true });
      run(
        "UPDATE media SET duration = ?, width = ?, height = ?, has_poster = ? WHERE id = ?",
        seconds, size?.width ?? null, size?.height ?? null, size ? 1 : 0, media.id,
      );
    } catch (err) {
      if (!exists(media.id)) return void (await removeLocalFiles(media.id)); // deleted meanwhile
      if (!(err instanceof BadVideo)) throw err;
      run("UPDATE media SET status = 'failed', error = ? WHERE id = ?", err.message, media.id);
      return;
    }
  }
  if (cloudEnabled) await copyToCloud(media.id, media.mime);
  const saved = run("UPDATE media SET status = 'ready', location = ? WHERE id = ?", cloudEnabled ? "cloud" : "local", media.id);
  if (!saved.changes && cloudEnabled) await removeCloudFiles(media.id);
  if (!saved.changes || cloudEnabled) {
    await removeLocalFiles(media.id).catch((err) => console.error(`Could not remove local files for ${media.id}:`, err));
  }
}
