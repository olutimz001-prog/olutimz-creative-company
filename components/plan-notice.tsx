import Link from "next/link";
import { ConfirmButton } from "@/components/forms";
import { cancelPlan } from "@/lib/actions";
import { cardOf } from "@/lib/cards";
import { keptUntil, spaceOf } from "@/lib/cleanup";
import { cardsReady } from "@/lib/paystack";
import { naira } from "@/lib/currency";
import { APP_NAME, formatBytes, formatDay } from "@/lib/config";
import { storageUsed, type User } from "@/lib/db";
import { mustConfirm } from "@/lib/email";
import { getPlan, isOverdue, paidDaysLeft, videoTime } from "@/lib/plans";

/** When files will be deleted, for anyone who has more than they pay for. */
function KeptUntil({ user }: { user: User }) {
  const until = keptUntil(user);
  if (!until) return null;
  return <p><strong>We keep all your files until {formatDay(until)}.</strong> After that we delete the oldest ones that don&apos;t fit in {formatBytes(spaceOf(user))}.</p>;
}

export function CancelPlan({ user }: { user: User }) {
  const free = getPlan("free");
  const { name } = getPlan(user.plan);
  const left = paidDaysLeft(user);
  return (
    <ConfirmButton
      action={cancelPlan}
      message={`Cancel ${name}? You'll go back to the free trial, with ${formatBytes(free.storage)} of storage and ${videoTime(free.videoMinutes)} of video. If you have more than ${formatBytes(free.storage)}, you can't upload until your files fit, and after 2 months we delete the oldest ones that don't.${left ? ` You will lose the ${left} day${left === 1 ? "" : "s"} you have already paid for.` : ""}${cardOf(user.id) ? " Your card won't be charged again." : ""}`}
      className="link-button danger"
    >
      Cancel {name}
    </ConfirmButton>
  );
}

/** Why uploads have stopped, and what to do about it. Undefined while uploads are allowed. */
export function uploadsStopped(user: User, money: (price: number) => string) {
  if (user.role === "admin") return;
  if (mustConfirm(user)) {
    return (
      <div className="panel stack stopped" role="status">
        <h2>Confirm your email to start uploading</h2>
        <p>We sent a link to <strong>{user.email}</strong>. Press it, and you can upload and share galleries.</p>
        <Link href="/confirm" className="button">Wrong address, or no email?</Link>
      </div>
    );
  }
  const plan = getPlan(user.plan);
  if (isOverdue(user)) {
    const card = cardOf(user.id);
    if (card) {
      return (
        <div className="panel stack stopped" role="status">
          <h2>{card.failures ? "Your card payment didn't go through" : "We're charging your card"}</h2>
          <p>{card.failures ? `We couldn't charge ${naira(plan.price)} to your card ending in ${card.last4}.` : `We're charging ${naira(plan.price)} to your card ending in ${card.last4}. Uploads come back in a few minutes.`} Your clients&apos; links still work.</p>
          {card.failures > 0 && <KeptUntil user={user} />}
          <div className="row"><Link href="/card" className="button primary">{card.failures ? "Use another card" : "See your card"}</Link><CancelPlan user={user} /></div>
        </div>
      );
    }
    return (
      <div className="panel stack stopped" role="status">
        <h2>{user.free_month === 1 ? "Your free month has ended" : `Your ${plan.name} month has ended`}</h2>
        <p>Pay {money(plan.price)} to upload again. Your clients&apos; links still work.{!cardsReady() && ` ${APP_NAME} will switch uploads back on once your payment is confirmed.`}</p>
        <KeptUntil user={user} />
        <div className="row"><Link href={cardsReady() ? "/card" : "/pay"} className="button primary">Pay {money(plan.price)}</Link><CancelPlan user={user} /></div>
      </div>
    );
  }
  const over = storageUsed(user.id) - user.storage_limit;
  if (over <= 0) return;
  return (
    <div className="panel stack stopped" role="status">
      <h2>Delete {formatBytes(over)} to upload again</h2>
      <p>You have more files than the {formatBytes(user.storage_limit)} on your plan. Your clients&apos; links still work. Delete the ones you no longer need, or choose a bigger plan.</p>
      <KeptUntil user={user} />
      <Link href="/pricing" className="button">See bigger plans</Link>
    </div>
  );
}

/** One line about the current plan: how long it lasts and what happens next. */
export function planLine(user: User, money: (price: number) => string) {
  const plan = getPlan(user.plan);
  if (!user.plan_until) return `${plan.name}.`;
  const day = formatDay(user.plan_until);
  if (isOverdue(user)) return `${plan.name}. Ended on ${day}.`;
  const card = cardOf(user.id);
  if (card) return `${plan.name}. ${user.free_month === 1 ? "Free" : "Paid"} until ${day}, then ${naira(plan.price)} a month from your card ending in ${card.last4}.`;
  return user.free_month === 1 ? `${plan.name}. Free until ${day}, then ${money(plan.price)} a month.` : `${plan.name}. Paid until ${day}.`;
}
