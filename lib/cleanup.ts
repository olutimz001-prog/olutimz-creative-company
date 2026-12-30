import { all, one, run, storageUsed, type Media, type User } from "./db";
import { emailFailed, emailReady, filesDeleted, filesWarning } from "./email";
import { deleteMedia } from "./media";
import { lastPayment } from "./payments";
import { addMonth, getPlan, isOverdue } from "./plans";

/*
 * Files that nobody pays for are kept for two months, then deleted, because storing them costs the company money.
 * Only what doesn't fit goes, oldest first. This can't be undone, so nothing is deleted unless
 * the last warning was really sent, at least a week before.
 */

const DAY = 24 * 60 * 60 * 1000;
const LAST = 3; // the number of warnings
const NOTICE = 7 * DAY;
/** A late payment or a card being tried again is not a reason to warn anyone yet. */
const LATE = 4 * DAY;

/** The space someone may keep: their plan while it is paid, and the free trial after that. */
export const spaceOf = (user: User) => (user.role === "admin" ? Infinity : isOverdue(user) ? Math.min(user.storage_limit, getPlan("free").storage) : user.storage_limit);
const isOver = (user: User) => user.role !== "admin" && storageUsed(user.id) > spaceOf(user);

/** The day files will be deleted, or undefined if everything fits. */
export function keptUntil(user: User) {
  if (!isOver(user)) return;
  const start = user.over_since ?? (isOverdue(user) ? user.plan_until! : Date.now());
  const lastWarning = user.over_warned >= LAST ? user.over_warned_at : Date.now();
  return Math.max(addMonth(addMonth(start)), lastWarning + NOTICE);
}

const fresh = (id: string) => one<User>("SELECT * FROM users WHERE id = ? AND status = 'active' AND role = 'photographer'", id);

async function look(id: string) {
  let user = fresh(id);
  if (!user) return;
  if (!isOver(user)) {
    if (user.over_since) run("UPDATE users SET over_since = NULL, over_warned = 0, over_warned_at = 0 WHERE id = ?", id);
    return;
  }
  if (!user.over_since) {
    if (isOverdue(user) && user.plan_until! > Date.now() - LATE) return;
    run("UPDATE users SET over_since = ? WHERE id = ?", isOverdue(user) ? user.plan_until : Date.now(), id);
    user = fresh(id)!;
  }
  // Their space became smaller after the last warning, so more would go than we told them. Warn again first.
  if (user.over_warned >= LAST && spaceOf(user) < user.over_space) {
    run("UPDATE users SET over_warned = ? WHERE id = ?", LAST - 1, id);
    user = fresh(id)!;
  }
  if (!emailReady()) return; // nobody can be warned, so nothing may be deleted

  const until = keptUntil(user)!;
  const left = until - Date.now();
  const warning = left <= NOTICE ? LAST : left <= 30 * DAY ? 2 : 1;
  if (warning > user.over_warned) {
    await filesWarning(user, storageUsed(id) - spaceOf(user), spaceOf(user), until);
    run("UPDATE users SET over_warned = ?, over_warned_at = ?, over_space = ? WHERE id = ?", warning, Date.now(), spaceOf(user), id);
    return;
  }
  if (left > 0 || user.over_warned < LAST || lastPayment(id)?.status === "waiting") return;
  await makeFit(id);
}

/** Keeps the newest files that fit and deletes the rest. */
async function makeFit(id: string) {
  const files = all<Media>("SELECT m.* FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE g.user_id = ? AND m.status <> 'uploading' ORDER BY m.created_at DESC, m.id DESC", id);
  let kept = 0;
  let deleted = 0;
  for (const file of files) {
    const user = fresh(id);
    if (!user || !isOver(user)) break; // paid, or changed plan, a moment ago
    if (kept + file.size <= spaceOf(user)) kept += file.size;
    else {
      await deleteMedia(file.id);
      deleted++;
    }
  }
  run("UPDATE users SET over_since = NULL, over_warned = 0, over_warned_at = 0 WHERE id = ?", id);
  console.log(`Deleted ${deleted} unpaid files of ${id}`);
  const user = fresh(id);
  if (user && deleted) await filesDeleted(user, deleted).catch(emailFailed);
}

const state = globalThis as unknown as { __cleanup?: { timer: NodeJS.Timeout; busy: boolean } };

/** Looks at every photographer once an hour. */
export function startCleanup() {
  if (state.__cleanup) return;
  const every = Number(process.env.EMAIL_HOST === "127.0.0.1" && process.env.CLEANUP_EVERY_MS) || 60 * 60 * 1000;
  const check = async () => {
    if (state.__cleanup!.busy) return;
    state.__cleanup!.busy = true;
    try {
      for (const { id } of all<{ id: string }>("SELECT id FROM users WHERE role = 'photographer' AND status = 'active'")) {
        await look(id).catch((err) => console.error(`Checking space of ${id} failed, will retry:`, err instanceof Error ? err.message : err));
      }
    } catch (err) {
      console.error("Space check stopped, will retry:", err);
    } finally {
      state.__cleanup!.busy = false;
    }
  };
  state.__cleanup = { timer: setInterval(check, every), busy: false };
  state.__cleanup.timer.unref();
  void check();
}