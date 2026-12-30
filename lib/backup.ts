import { copyFile, link, mkdir, readdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { one, run } from "./db";
import { DATA_DIR } from "./paths";
import { PROOF_DIR } from "./payments";
import { cloudEnabled, copyBackupToCloud } from "./storage";

/*
 * A daily copy of the database (accounts, galleries, plans, activity) and the payment pictures.
 * Photos and videos are not included: they are already in cloud storage.
 * To put one back: npm run restore-backup
 */

const HOUR = 60 * 60 * 1000;
const KEEP = 14; // the Privacy page says about two weeks
const DIR = path.join(DATA_DIR, "backups", "auto");
const NAME = /^\d{4}-\d{2}-\d{2}-\d{6}$/;
const IN_CLOUD = "cloud_backup";
/** Off until BACKUP_TO_CLOUD=1, because the copy holds people's details. */
const toCloud = cloudEnabled && process.env.BACKUP_TO_CLOUD === "1";

const nameFor = (time: number) => new Date(time).toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "");
const timeOf = (name: string) => Date.parse(name.replace(/-(\d{2})(\d{2})(\d{2})$/, "T$1:$2:$3Z"));

const list = async () => (await readdir(DIR).catch(() => [])).filter((n) => NAME.test(n)).sort().reverse();
const lastInCloud = () => one<{ value: string }>("SELECT value FROM settings WHERE key = ?", IN_CLOUD)?.value;

/** For the owners' page. `late` means something is wrong: a day was missed. */
export async function backupStatus() {
  const [newest] = await list();
  const cloud = lastInCloud();
  const late = (name?: string) => !name || Date.now() - timeOf(name) > 48 * HOUR;
  return { at: newest && timeOf(newest), cloudAt: toCloud && cloud ? timeOf(cloud) : undefined, toCloud, late: late(newest) || (toCloud && late(cloud)) };
}

async function makeBackup() {
  const name = nameFor(Date.now());
  const part = path.join(DIR, `${name}.part`);
  // Anything unfinished is from a backup that was interrupted.
  for (const old of await readdir(DIR).catch(() => [])) if (old.endsWith(".part")) await rm(path.join(DIR, old), { recursive: true, force: true });
  await mkdir(path.join(part, "proofs"), { recursive: true });
  const file = path.join(part, "app.db");
  run("VACUUM INTO ?", file);
  const copy = new DatabaseSync(file, { readOnly: true });
  try {
    if (copy.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok") throw new Error("The copy is damaged");
  } finally {
    copy.close();
  }
  for (const proof of await readdir(PROOF_DIR).catch(() => [])) {
    const [from, to] = [path.join(PROOF_DIR, proof), path.join(part, "proofs", proof)];
    // A link takes no extra space. These pictures are never changed after they are saved.
    await link(from, to).catch(() => copyFile(from, to));
  }
  await rename(part, path.join(DIR, name));
  for (const old of (await list()).slice(KEEP)) await rm(path.join(DIR, old), { recursive: true, force: true });
}

async function backUpIfDue() {
  const [last] = await list();
  if (!last || Math.abs(Date.now() - timeOf(last)) > 23.5 * HOUR) await makeBackup();
  const names = await list();
  if (!toCloud || !names[0] || lastInCloud() === names[0]) return;
  await copyBackupToCloud(path.join(DIR, names[0]), names[0], KEEP);
  run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", IN_CLOUD, names[0]);
}

const state = globalThis as unknown as { __backups?: NodeJS.Timeout };

/** Checks now and every hour, so a computer that was switched off catches up. */
export function startBackups() {
  if (state.__backups) return;
  const check = () => backUpIfDue().catch((err) => console.error("Backup failed, will retry in an hour:", err));
  (state.__backups = setInterval(check, HOUR)).unref();
  void check();
}