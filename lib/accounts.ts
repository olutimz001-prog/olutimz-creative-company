import { rm } from "node:fs/promises";
import { refundDue } from "./cards";
import { all, one, run, type User } from "./db";
import { proofPath } from "./payments";
import { cloudEnabled, removeLocalFiles, removeManyCloudFiles } from "./storage";

/**
 * Deletes a photographer and everything of theirs. Returns why not, if it can't be done.
 * If it stops halfway the account stays suspended, and doing it again finishes the work.
 */
export async function deleteAccount(user: User): Promise<string | undefined> {
  if (one("SELECT 1 AS x FROM charges WHERE user_id = ? AND status = 'started' AND created_at > ?", user.id, Date.now() - 60 * 60 * 1000)) return "They may be paying right now. Try again in an hour.";
  const owed = () => one("SELECT 1 AS x FROM charges WHERE user_id = ? AND refund = 'due'", user.id);
  if (owed()) {
    await refundDue();
    if (owed()) return "We still owe them a refund that hasn't gone through. Try again later.";
  }
  run("UPDATE users SET status = 'suspended' WHERE id = ?", user.id); // nothing new can be uploaded or charged from here
  run("DELETE FROM sessions WHERE user_id = ?", user.id);
  run("DELETE FROM cards WHERE user_id = ?", user.id);
  const media = all<{ id: string }>("SELECT m.id FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE g.user_id = ?", user.id).map((m) => m.id);
  const payments = all<{ id: string }>("SELECT id FROM payments WHERE user_id = ?", user.id);
  try {
    if (cloudEnabled) await removeManyCloudFiles(media);
    for (const id of media) await removeLocalFiles(id);
    for (const { id } of payments) await rm(proofPath(id), { force: true });
  } catch (err) {
    console.error(`Deleting account ${user.id} stopped:`, err);
    return "Some files couldn't be deleted. The account is suspended for now. Try again in a few minutes.";
  }
  run("DELETE FROM users WHERE id = ?", user.id); // galleries, likes, downloads and payments go with it
  // A video may have been on its way to the cloud meanwhile.
  if (cloudEnabled) await removeManyCloudFiles(media).catch((err) => console.error(`Second clean-up for ${user.id} failed:`, err));
}