// Puts a backup back. Stop the site first.
//   npm run restore-backup                    lists the backups
//   npm run restore-backup -- latest          or a name from the list, or the path of a downloaded .db file
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATA = process.env.DATA_DIR || path.join(process.cwd(), "data");
const AUTO = path.join(DATA, "backups", "auto");
const live = path.join(DATA, "app.db");
const stop = (message) => { console.error(message); process.exit(1); };

const names = existsSync(AUTO) ? readdirSync(AUTO).filter((n) => /^\d{4}-\d{2}-\d{2}-\d{6}$/.test(n)).sort().reverse() : [];
const wanted = process.argv[2];
if (!wanted) {
  console.log(names.length ? `Backups, newest first (times are UTC):\n  ${names.join("\n  ")}` : "There are no automatic backups yet.");
  process.exit(0);
}
const name = wanted === "latest" ? names[0] : wanted;
if (!name) stop("There are no automatic backups yet.");
const folder = names.includes(name) ? path.join(AUTO, name) : undefined;
const from = folder ? path.join(folder, "app.db") : path.resolve(name);
if (!existsSync(from) || !statSync(from).isFile() || from === path.resolve(live)) stop(`No backup called "${name}".`);

let counts;
try {
  const copy = new DatabaseSync(from, { readOnly: true });
  const n = (table) => copy.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  if (copy.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") throw new Error("damaged");
  counts = `${n("users")} accounts and ${n("galleries")} galleries`;
  copy.close();
} catch {
  stop("That backup can't be read. Nothing was changed.");
}

if (existsSync(live)) {
  // Leaving WAL mode only works when nothing else has the database open.
  let now;
  try {
    now = new DatabaseSync(live);
    now.exec("PRAGMA busy_timeout = 1000; PRAGMA journal_mode = DELETE;");
  } catch (err) {
    if (/locked|busy/i.test(err.message)) stop("The site is still running. Stop it first, then try again. Nothing was changed.");
    console.log("The current database is damaged. It is kept as it is.");
  } finally {
    now?.close(); // Windows can't move a file that is still open
  }
}

const kept = path.join(DATA, "backups", `before-restore-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}`);
mkdirSync(kept, { recursive: true });
copyFileSync(from, `${live}.new`);
for (const end of ["", "-wal", "-shm"]) if (existsSync(live + end)) renameSync(live + end, path.join(kept, `app.db${end}`));
renameSync(`${live}.new`, live);
if (folder && existsSync(path.join(folder, "proofs"))) cpSync(path.join(folder, "proofs"), path.join(DATA, "proofs"), { recursive: true, force: false });
console.log(`Restored ${counts} from ${name}.\nWhat was there before is kept in ${kept}.\nStart the site again.`);