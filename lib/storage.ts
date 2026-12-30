import { DeleteObjectsCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createReadStream } from "node:fs";
import { mkdir, open, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import { DATA_DIR } from "./paths";

/*
 * All file access goes through this module. Uploads always arrive in the data
 * folder, where they are processed. If cloud storage is configured (see
 * .env.example) the finished files then move to a private bucket.
 */

const FILES = { original: "original", video: "web.mp4", preview: "preview.webp", thumb: "thumb.webp" };
export type Variant = keyof typeof FILES;
export const VARIANTS = Object.keys(FILES) as Variant[];

const dir = (mediaId: string) => path.join(DATA_DIR, "media", mediaId);
export const filePath = (mediaId: string, variant: Variant) => path.join(dir(mediaId), FILES[variant]);

// Local files

export async function createFile(mediaId: string) {
  await mkdir(dir(mediaId), { recursive: true });
  await writeFile(filePath(mediaId, "original"), "");
}

export async function fileSize(mediaId: string, variant: Variant) {
  try {
    return (await stat(/*turbopackIgnore: true*/ filePath(mediaId, variant))).size;
  } catch {
    return undefined;
  }
}

/** Appends a request body, stopping if the file would exceed maxSize. Returns the new size. */
export async function appendToFile(mediaId: string, body: ReadableStream<Uint8Array>, maxSize: number) {
  const file = await open(filePath(mediaId, "original"), "a");
  const reader = body.getReader();
  try {
    let size = (await file.stat()).size;
    while (true) {
      const { done, value } = await reader.read();
      if (done) return size;
      if (size + value.length > maxSize) throw new Error("File is larger than announced");
      await file.writeFile(value);
      size += value.length;
    }
  } finally {
    reader.cancel().catch(() => {});
    await file.close();
  }
}

export async function readHead(mediaId: string, length: number) {
  const file = await open(filePath(mediaId, "original"), "r");
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await file.close();
  }
}

export const readFileStream = (mediaId: string, variant: Variant, range?: { start: number; end: number }) =>
  createReadStream(/*turbopackIgnore: true*/ filePath(mediaId, variant), range);

export const removeLocalFiles = (mediaId: string) => rm(dir(mediaId), { recursive: true, force: true, maxRetries: 3 });

// Cloud files

const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
export const cloudEnabled = Boolean(S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY);

let client: S3Client | undefined;
function s3() {
  if (!cloudEnabled) throw new Error("Cloud storage is not configured. See .env.example.");
  return (client ??= new S3Client({
    region: "auto",
    endpoint: S3_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: S3_ACCESS_KEY_ID!, secretAccessKey: S3_SECRET_ACCESS_KEY! },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  }));
}

const key = (mediaId: string, variant: Variant) => `media/${mediaId}/${FILES[variant]}`;

/** Copies every local file of an item to the bucket. Throws if any copy fails. */
export async function copyToCloud(mediaId: string, originalType: string) {
  if ((await fileSize(mediaId, "original")) === undefined) throw new Error("The original file is missing");
  for (const variant of VARIANTS) {
    if ((await fileSize(mediaId, variant)) === undefined) continue;
    await new Upload({
      client: s3(),
      partSize: 16 * 1024 * 1024,
      queueSize: 3,
      params: {
        Bucket: S3_BUCKET,
        Key: key(mediaId, variant),
        Body: readFileStream(mediaId, variant),
        ContentType: variant === "original" ? originalType : variant === "video" ? "video/mp4" : "image/webp",
      },
    }).done();
  }
}

/** A temporary link straight to the bucket, so large files don't pass through this server. */
export const cloudUrl = (mediaId: string, variant: Variant, disposition?: string) =>
  getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: key(mediaId, variant), ResponseContentDisposition: disposition }),
    { expiresIn: 6 * 60 * 60 }, // long enough to finish watching a long video
  );

export async function cloudStream(mediaId: string, variant: Variant) {
  const { Body } = await s3().send(new GetObjectCommand({ Bucket: S3_BUCKET, Key: key(mediaId, variant) }));
  return Body as Readable;
}

/** A whole small file, wherever it is kept. */
export async function readSmallFile(mediaId: string, variant: "preview" | "thumb") {
  if ((await fileSize(mediaId, variant)) !== undefined) return readFile(/*turbopackIgnore: true*/ filePath(mediaId, variant));
  const parts: Buffer[] = [];
  for await (const part of await cloudStream(mediaId, variant)) parts.push(part);
  return Buffer.concat(parts);
}

export async function removeCloudFiles(mediaId: string) {
  const result = await s3().send(
    new DeleteObjectsCommand({ Bucket: S3_BUCKET, Delete: { Objects: VARIANTS.map((v) => ({ Key: key(mediaId, v) })), Quiet: true } }),
  );
  if (result.Errors?.length) throw new Error(result.Errors[0].Message);
}

/** Removes every file of many items, 1000 files at a time, the most the bucket takes. */
export async function removeManyCloudFiles(mediaIds: string[]) {
  const keys = mediaIds.flatMap((id) => VARIANTS.map((v) => ({ Key: key(id, v) })));
  for (let i = 0; i < keys.length; i += 1000) {
    const result = await s3().send(new DeleteObjectsCommand({ Bucket: S3_BUCKET, Delete: { Objects: keys.slice(i, i + 1000), Quiet: true } }));
    if (result.Errors?.length) throw new Error(result.Errors[0].Message);
  }
}

/** Sends one backup folder to the bucket, then removes all but the newest few there. */
export async function copyBackupToCloud(folder: string, name: string, keep: number) {
  const keys: string[] = [];
  let next: string | undefined;
  do {
    const page = await s3().send(new ListObjectsV2Command({ Bucket: S3_BUCKET, Prefix: "backups/", ContinuationToken: next }));
    keys.push(...(page.Contents ?? []).map((o) => o.Key!));
    next = page.NextContinuationToken;
  } while (next);
  const put = async (Key: string, file: string) => s3().send(new PutObjectCommand({ Bucket: S3_BUCKET, Key, Body: await readFile(/*turbopackIgnore: true*/ file) }));
  // Payment pictures never change, so each is sent once.
  const proofs = await readdir(path.join(/*turbopackIgnore: true*/ folder, "proofs"));
  for (const proof of proofs) if (!keys.includes(`backups/proofs/${proof}`)) await put(`backups/proofs/${proof}`, path.join(/*turbopackIgnore: true*/ folder, "proofs", proof));
  const database = `backups/${name}.db`;
  await put(database, path.join(/*turbopackIgnore: true*/ folder, "app.db"));
  const old = [...new Set([...keys.filter((k) => /^backups\/[\d-]+\.db$/.test(k)), database])].sort().reverse().slice(keep);
  if (!old.length) return;
  const result = await s3().send(new DeleteObjectsCommand({ Bucket: S3_BUCKET, Delete: { Objects: old.map((Key) => ({ Key })), Quiet: true } }));
  if (result.Errors?.length) throw new Error(result.Errors[0].Message);
}
