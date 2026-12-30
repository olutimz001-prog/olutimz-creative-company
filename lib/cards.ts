import { addPaidMonth, switchPlan } from "./billing";
import { all, newId, one, run, type User } from "./db";
import { cardFailed, cardReminder, emailFailed, siteUrl } from "./email";
import { cardsReady, chargeCard, findTransaction, giveBack, openCheckout, Refused, type Transaction } from "./paystack";
import { getPlan, isOverdue, isPaidPlan } from "./plans";

/*
 * Cards charged once a month. Every charge has its own reference, written down before Paystack is asked.
 * Paystack takes each reference only once, so a restart, a lost answer or a restored backup can't charge twice.
 */

export type Card = { user_id: string; plan: string; code: string; email: string; brand: string; last4: string; expires: string; failures: number; next_try: number; reminded: number; created_at: number };
type Charge = { reference: string; user_id: string; kind: "check" | "first" | "renew"; plan: string; amount: number; status: "started" | "paid" | "failed"; refund: "" | "due" | "done"; created_at: number };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Paystack can only remember a card after a successful payment, so a card added before anything is due starts with this one, in naira. */
export const CHECK = 50;
export const MOST_TRIES = 3;

export const cardOf = (userId: string) => one<Card>("SELECT * FROM cards WHERE user_id = ?", userId);
export const removeCard = (userId: string) => run("DELETE FROM cards WHERE user_id = ?", userId);

/** What adding a card would do now. `now` is the price to pay at once, or undefined when it is only a check. */
export function cardOffer(user: User): { plan: string; now?: number } | undefined {
  if (!cardsReady() || user.role === "admin") return;
  if (user.requested_plan) return { plan: user.requested_plan, now: getPlan(user.requested_plan).price };
  if (!isPaidPlan(user.plan) || !user.plan_until) return;
  return { plan: user.plan, now: isOverdue(user) ? getPlan(user.plan).price : undefined };
}

/** Prepares a payment and returns the address of Paystack's page. Undefined if there have been too many tries. */
export async function beginCard(user: User) {
  const offer = cardOffer(user);
  if (!offer) return;
  if (one<{ n: number }>("SELECT COUNT(*) AS n FROM charges WHERE user_id = ? AND kind <> 'renew' AND created_at > ?", user.id, Date.now() - 60 * MINUTE)!.n >= 10) return;
  const reference = `card-${newId()}`;
  const amount = (offer.now ?? CHECK) * 100;
  run("INSERT INTO charges (reference, user_id, kind, plan, amount, created_at) VALUES (?, ?, ?, ?, ?, ?)", reference, user.id, offer.now ? "first" : "check", offer.plan, amount, Date.now());
  return openCheckout({ reference, email: user.email, amount, callback_url: `${await siteUrl()}/api/card` });
}

export type Outcome = "ok" | "unpaid" | "one-time";

/** Applies a payment made on Paystack's page, once, however many times it is asked. */
export async function finishCard(reference: string, userId: string): Promise<Outcome> {
  const charge = one<Charge>("SELECT * FROM charges WHERE reference = ? AND user_id = ? AND kind <> 'renew'", reference, userId);
  if (!charge) return "unpaid";
  const found = await findTransaction(reference);
  if (!isPaid(charge, found)) return "unpaid";
  if (apply(charge, found)) await refundDue();
  return found.authorization?.reusable ? "ok" : "one-time";
}

const isPaid = (charge: Charge, t: Transaction) => t.status === "success" && t.amount === charge.amount && t.currency === "NGN";

/** Records a successful payment and gives what it paid for, together or not at all. False if that was already done. */
function apply(charge: Charge, t: Transaction) {
  run("BEGIN IMMEDIATE");
  try {
    const first = run("UPDATE charges SET status = 'paid' WHERE reference = ? AND status <> 'paid'", charge.reference).changes > 0;
    if (first) {
      const user = one<User>("SELECT * FROM users WHERE id = ?", charge.user_id)!;
      const back = () => run("UPDATE charges SET refund = 'due' WHERE reference = ?", charge.reference);
      if (charge.kind === "renew") {
        // Cancelled or changed while the bank was answering: they shouldn't pay.
        if (user.plan !== charge.plan) back();
        else {
          addPaidMonth(user.id);
          run("UPDATE cards SET failures = 0, next_try = 0 WHERE user_id = ?", user.id);
        }
      } else {
        const card = t.authorization;
        const usable = !!card?.reusable && !!card.authorization_code;
        if (charge.kind === "check") back();
        else if (user.plan === charge.plan) {
          addPaidMonth(user.id);
          run("UPDATE users SET requested_plan = NULL WHERE id = ? AND requested_plan = ?", user.id, charge.plan);
        } else switchPlan(user.id, charge.plan);
        const plan = one<User>("SELECT * FROM users WHERE id = ?", user.id)!.plan;
        if (usable && plan === charge.plan) {
          run(
            "INSERT OR REPLACE INTO cards (user_id, plan, code, email, brand, last4, expires, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            user.id, plan, card.authorization_code!, user.email, card.brand?.trim() || "card", card.last4 ?? "", `${card.exp_month ?? ""}/${card.exp_year ?? ""}`, Date.now(),
          );
        }
      }
    }
    run("COMMIT");
    return first;
  } catch (err) {
    run("ROLLBACK");
    throw err;
  }
}

/** Gives back the small checks, and anything charged by mistake. Whatever fails is tried again later. */
export async function refundDue() {
  for (const { reference } of all<Charge>("SELECT * FROM charges WHERE refund = 'due' AND status = 'paid'")) {
    try {
      await giveBack(reference);
    } catch (err) {
      if (!(err instanceof Refused && /already|fully reversed|fully refunded/i.test(err.message))) {
        console.error(`Refund of ${reference} failed, will retry:`, err instanceof Error ? err.message : err);
        continue;
      }
    }
    run("UPDATE charges SET refund = 'done' WHERE reference = ?", reference);
  }
}
/** Refunds that have not gone through for two days, for the owners. */
export const stuckRefunds = () => one<{ n: number }>("SELECT COUNT(*) AS n FROM charges WHERE refund = 'due' AND created_at < ?", Date.now() - 2 * DAY)!.n;

/** Charges one card for the month that has ended. */
async function renew(user: User, card: Card) {
  // Made only from saved facts, so the same month and try always gets the same reference.
  const reference = `renew-${user.id}-${user.plan_until}-${card.created_at}-${card.failures}`;
  run("INSERT OR IGNORE INTO charges (reference, user_id, kind, plan, amount, created_at) VALUES (?, ?, 'renew', ?, ?, ?)", reference, user.id, card.plan, getPlan(card.plan).price * 100, Date.now());
  const charge = one<Charge>("SELECT * FROM charges WHERE reference = ?", reference)!;
  let result: Transaction;
  try {
    result = await findTransaction(reference); // asked before, but the answer never arrived
  } catch (err) {
    if (!(err instanceof Refused)) throw err;
    try {
      result = await chargeCard({ reference, email: card.email, amount: charge.amount, authorization_code: card.code });
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      result = { status: "failed", amount: 0, currency: "" };
    }
  }
  if (isPaid(charge, result)) {
    apply(charge, result);
    return;
  }
  if (!result.paused && !["failed", "abandoned", "reversed", "success"].includes(result.status)) return; // the bank is still deciding
  run("UPDATE charges SET status = 'failed' WHERE reference = ?", reference);
  const failures = card.failures + 1;
  const next = Date.now() + failures * DAY;
  const changed = run("UPDATE cards SET failures = ?, next_try = ? WHERE user_id = ? AND created_at = ? AND failures = ?", failures, next, user.id, card.created_at, card.failures).changes;
  if (changed) await cardFailed(user, card.last4, getPlan(card.plan).price, failures < MOST_TRIES ? next : undefined).catch(emailFailed);
}

type Due = User & { card: string };
const withCards = (where: string, ...args: number[]) =>
  all<Due>(`SELECT u.* FROM users u JOIN cards c ON c.user_id = u.id WHERE u.role = 'photographer' AND u.status = 'active' AND u.plan = c.plan AND ${where}`, ...args);

async function work() {
  const now = Date.now();
  const quietly = async (what: string, job: () => Promise<unknown>) => {
    try {
      await job();
    } catch (err) {
      console.error(`${what} failed, will retry:`, err instanceof Error ? err.message : err);
    }
  };
  // Someone paid but closed the page before coming back to us.
  for (const c of all<Charge>("SELECT * FROM charges WHERE status = 'started' AND kind <> 'renew' AND created_at BETWEEN ? AND ?", now - DAY, now - 2 * MINUTE)) {
    await quietly("Checking a payment", async () => {
      try {
        await finishCard(c.reference, c.user_id);
      } catch (err) {
        if (!(err instanceof Refused)) throw err;
      }
    });
  }
  for (const user of withCards("u.plan_until > ? AND u.plan_until <= ? AND c.reminded <> u.plan_until", now, now + 3 * DAY)) {
    await quietly("A card reminder", async () => {
      const card = cardOf(user.id)!;
      await cardReminder(user, card.last4, getPlan(card.plan).price, user.plan_until!);
      run("UPDATE cards SET reminded = ? WHERE user_id = ?", user.plan_until, user.id);
    });
  }
  for (const { id } of withCards("u.plan_until <= ? AND c.next_try <= ? AND c.failures < ?", now, now, MOST_TRIES)) {
    await quietly("Charging a card", async () => {
      // Read again, because someone may have cancelled while the others were being charged.
      const user = one<User>("SELECT * FROM users WHERE id = ?", id);
      const card = cardOf(id);
      if (user && card && user.plan === card.plan && user.plan_until !== null && user.plan_until <= Date.now()) await renew(user, card);
    });
  }
  await quietly("Refunds", refundDue);
}

const state = globalThis as unknown as { __cards?: { timer: NodeJS.Timeout; busy: boolean } };

export function startCards() {
  if (!cardsReady() || state.__cards) return;
  const every = Number(process.env.PAYSTACK_URL?.startsWith("http://127.0.0.1:") && process.env.CARDS_EVERY_MS) || 5 * MINUTE;
  const check = async () => {
    if (state.__cards!.busy) return;
    state.__cards!.busy = true;
    try {
      await work();
    } catch (err) {
      console.error("Card work stopped, will retry:", err);
    } finally {
      state.__cards!.busy = false;
    }
  };
  state.__cards = { timer: setInterval(check, every), busy: false };
  state.__cards.timer.unref();
  void check();
}