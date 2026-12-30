import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { DATA_DIR } from "./paths";
import { setUpDatabase } from "./schema.mjs";

export type User = {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: "photographer" | "admin";
  status: "active" | "suspended";
  storage_limit: number;
  plan: string;
  requested_plan: string | null;
  plan_until: number | null;
  email_confirmed: 0 | 1;
  free_month: 0 | 1 | 2;
  over_since: number | null;
  over_warned: number;
  over_warned_at: number;
  over_space: number;
  created_at: number;
};

export type Gallery = {
  id: string;
  user_id: string;
  slug: string;
  title: string;
  description: string;
  event_date: string | null;
  password_hash: string | null;
  allow_downloads: number;
  published: number;
  cover_media_id: string | null;
  design: string;
  allow_favorites: number;
  ask_email: number;
  created_at: number;
};

export type Media = {
  id: string;
  gallery_id: string;
  kind: "photo" | "video";
  filename: string;
  mime: string;
  size: number;
  width: number | null;
  height: number | null;
  has_poster: number;
  duration: number | null; // seconds, videos only
  error: string | null;
  location: "local" | "cloud";
  status: "uploading" | "processing" | "ready" | "failed";
  created_at: number;
};

// Kept on globalThis so hot reloads in development reuse one connection.
const store = globalThis as unknown as { __db?: DatabaseSync };

function db() {
  if (!store.__db) {
    mkdirSync(DATA_DIR, { recursive: true });
    const d = new DatabaseSync(path.join(DATA_DIR, "app.db"));
    d.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    setUpDatabase(d);
    store.__db = d;
  }
  return store.__db;
}

export function one<T>(sql: string, ...args: SQLInputValue[]) {
  const row = db().prepare(sql).get(...args);
  return row ? ({ ...row } as T) : undefined;
}

export function all<T>(sql: string, ...args: SQLInputValue[]) {
  return db().prepare(sql).all(...args).map((r) => ({ ...r }) as T);
}

export function run(sql: string, ...args: SQLInputValue[] | [Record<string, SQLInputValue>]) {
  return db().prepare(sql).run(...(args as SQLInputValue[]));
}

/** Random secret used to sign gallery access cookies, created on first use. */
export function appSecret() {
  run("INSERT OR IGNORE INTO settings (key, value) VALUES ('secret', ?)", randomBytes(32).toString("hex"));
  return one<{ value: string }>("SELECT value FROM settings WHERE key = 'secret'")!.value;
}

export function newId(bytes = 12) {
  return randomBytes(bytes).toString("hex");
}

export function videoSecondsUsed(userId: string) {
  return one<{ n: number }>(
    "SELECT COALESCE(SUM(m.duration), 0) AS n FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE g.user_id = ? AND m.status = 'ready'",
    userId,
  )!.n;
}

export function storageUsed(userId: string) {
  return one<{ n: number }>(
    "SELECT COALESCE(SUM(m.size), 0) AS n FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE g.user_id = ?",
    userId,
  )!.n;
}
