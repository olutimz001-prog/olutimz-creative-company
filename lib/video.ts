import ffmpegStatic from "ffmpeg-static";
import { spawn } from "node:child_process";
import { rename, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { filePath, readHead } from "./storage";

const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg";

/** A problem with the video itself, as opposed to one with this server. */
export class BadVideo extends Error {}

function ffmpeg(args: string[], cwd: string) {
  return new Promise<{ code: number | null; out: string; log: string }>((resolve, reject) => {
    const child = spawn(/*turbopackIgnore: true*/ FFMPEG, ["-hide_banner", "-nostdin", "-y", ...args], { cwd, windowsHide: true });
    let out = "";
    let log = "";
    child.stdout.on("data", (d) => { out = (out + d).slice(-4000); });
    child.stderr.on("data", (d) => { log = (log + d).slice(0, 20_000); });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, out, log }));
    // Low priority keeps the website responsive while a video converts.
    try {
      if (child.pid) os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {}
  });
}

/** Identifies the container from its first bytes. Undefined if it isn't a video we accept. */
export async function videoFormat(mediaId: string) {
  const head = await readHead(mediaId, 12);
  if (head.subarray(0, 4).toString("hex") === "1a45dfa3") return "matroska";
  if (["ftyp", "moov", "mdat", "wide", "free", "skip"].includes(head.subarray(4, 8).toString("latin1"))) return "mov";
}

/**
 * Makes an MP4 (H.264) that plays on any phone or browser, plus a still frame.
 * Returns the length in seconds.
 */
export async function convertVideo(mediaId: string, maxSide: number, maxSeconds: number) {
  const format = await videoFormat(mediaId);
  if (!format) throw new BadVideo("This isn't a video we can read.");
  const cwd = path.dirname(filePath(mediaId, "original"));
  // Naming the format and allowing only local files stops a crafted upload from
  // making ffmpeg open other files or web addresses.
  const input = ["-protocol_whitelist", "file", "-f", format, "-i", "file:original"];
  const tooLong = () => new BadVideo("This video is longer than the video time left on your plan.");

  const info = await ffmpeg(input, cwd);
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(info.log);
  if (d && Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) > maxSeconds + 1) throw tooLong();
  if (!/Stream #.*Video:/.test(info.log)) throw new BadVideo("There's no video in this file, or it is damaged.");

  // Limits the longer side, never enlarges, and keeps both sides even as H.264 requires.
  const side = (a: string, b: string) => `'if(gte(${a},${b}),trunc(min(${a},${maxSide})/2)*2,-2)'`;
  const scale = `scale=w=${side("iw", "ih")}:h='if(gte(iw,ih),-2,trunc(min(ih,${maxSide})/2)*2)'`;
  const result = await ffmpeg(
    [
      ...input, "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1",
      ...(Number.isFinite(maxSeconds) ? ["-t", String(Math.ceil(maxSeconds) + 2)] : []),
      "-vf", scale, "-fpsmax", "60",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "160k", "-ac", "2",
      "-movflags", "+faststart", "-progress", "pipe:1", "-nostats", "-f", "mp4", "file:converting.tmp",
    ],
    cwd,
  );
  const temp = path.join(cwd, "converting.tmp");
  try {
    const seconds = Number([...result.out.matchAll(/out_time_us=(\d+)/g)].at(-1)?.[1] ?? 0) / 1e6;
    if (result.code !== 0 || !seconds) {
      console.error(`Converting ${mediaId} failed:`, result.log.slice(-1500));
      throw new BadVideo("This video couldn't be converted. Export it as MP4 and upload it again.");
    }
    if (seconds > maxSeconds + 1) throw tooLong();
    await rename(temp, filePath(mediaId, "video"));
    const frame = path.join(cwd, "frame.png");
    await ffmpeg(["-ss", String(Math.min(1, seconds / 2)), "-i", "file:web.mp4", "-frames:v", "1", "file:frame.png"], cwd);
    return { seconds, frame };
  } finally {
    await rm(temp, { force: true }).catch(() => {});
  }
}
