import { one, run, type User } from "./db";
import { addMonth, firstMonthEnds, getPlan, isPaidPlan } from "./plans";

/** One more month, counted from the end of the current one. */
export function addPaidMonth(userId: string) {
  const user = one<User>("SELECT * FROM users WHERE id = ? AND plan <> 'free'", userId);
  if (user) run("UPDATE users SET plan_until = ?, free_month = 2 WHERE id = ?", addMonth(Math.max(Date.now(), user.plan_until ?? 0)), userId);
}

/** Resets the storage limit to match the plan. Moving to a paid plan starts a paid month, plus the days left on the old one. */
export function switchPlan(userId: string, id: string) {
  const user = one<User>("SELECT * FROM users WHERE id = ?", userId);
  if (!user) return;
  run(
    `UPDATE users SET plan = $id, storage_limit = $storage, requested_plan = NULL,
       plan_until = CASE WHEN plan = $id THEN plan_until ELSE $until END,
       free_month = CASE WHEN plan <> $id AND free_month = 1 THEN 2 ELSE free_month END
     WHERE id = $user`,
    { $id: id, $storage: getPlan(id).storage, $until: isPaidPlan(id) ? firstMonthEnds(user, id) : null, $user: userId },
  );
  // A card may only be charged for the plan its owner agreed to.
  run("DELETE FROM cards WHERE user_id = ? AND plan <> ?", userId, id);
}