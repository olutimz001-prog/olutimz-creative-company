import type { User } from "@/lib/db";
import { carriedDays, getPlan, paidDaysLeft } from "@/lib/plans";

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/** Tells someone changing plan that the days they already paid for are not lost. */
export function Carried({ user, plan }: { user: User; plan: string }) {
  const extra = carriedDays(user, plan);
  if (!extra) return null;
  return <p>You have {days(paidDaysLeft(user))} left on {getPlan(user.plan).name}. We add {days(extra)} to your first month of {getPlan(plan).name}, which is worth the same.</p>;
}