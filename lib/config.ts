// Change the platform name here; it is used everywhere in the app.
export const APP_NAME = "Olutimz Creative Company";

/** Shown when a page of the site is shared in WhatsApp and other apps. */
export const SHARE_IMAGE = { url: "/share.jpg", width: 1200, height: 630 };

export const GB = 1024 ** 3;
export const MAX_FILE_SIZE = 10 * GB;
export const CHUNK_SIZE = 8 * 1024 * 1024;

/** File types we accept, and the content type each is served with. */
export const FILE_TYPES: Record<string, { kind: "photo" | "video"; mime: string }> = {
  jpg: { kind: "photo", mime: "image/jpeg" },
  jpeg: { kind: "photo", mime: "image/jpeg" },
  png: { kind: "photo", mime: "image/png" },
  webp: { kind: "photo", mime: "image/webp" },
  mp4: { kind: "video", mime: "video/mp4" },
  m4v: { kind: "video", mime: "video/mp4" },
  mov: { kind: "video", mime: "video/quicktime" },
  webm: { kind: "video", mime: "video/webm" },
};

export function fileType(filename: string) {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return Object.hasOwn(FILE_TYPES, ext) ? FILE_TYPES[ext] : undefined;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let i = -1;
  do {
    n /= 1024;
    i++;
  } while (n >= 1024 && i < units.length - 1);
  return `${n >= 100 || Number.isInteger(n) ? Math.round(n) : n.toFixed(1)} ${units[i]}`;
}

export const formatDay = (time: number) => formatDate(new Date(time).toISOString().slice(0, 10));

/** The day and time in Nigeria. */
export const formatMoment = (time: number) =>
  new Date(time).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

export function formatDate(date: string) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
