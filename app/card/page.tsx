import Link from "next/link";
import { redirect } from "next/navigation";
import { Carried } from "@/components/carried";
import { Footer } from "@/components/footer";
import { ConfirmButton, StateForm } from "@/components/forms";
import { PlanCard, Questions } from "@/components/plan-card";
import { CancelPlan } from "@/components/plan-notice";
import { Band } from "@/components/topbar";
import { addCard, forgetCard, withdrawRequest } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { cardOf, cardOffer, CHECK, MOST_TRIES } from "@/lib/cards";
import { formatDay } from "@/lib/config";
import { naira } from "@/lib/currency";
import { cardsAreTest } from "@/lib/paystack";
import { firstMonthEnds, getPlan, isOverdue, isPaidPlan } from "@/lib/plans";

export const metadata = { title: "Your card" };

const PROBLEMS: Record<string, string> = {
  unpaid: "The payment didn't go through, so your card wasn't added. You can try again or use another card.",
  "one-time": "Your bank doesn't allow this card to be charged each month. If you paid for this month, your plan is on. Add another card for the months after. If it was only the card check, we will send the money back.",
  unknown: "We couldn't reach the payment company to check. If you paid, your plan will update by itself within a few minutes. Please don't pay again yet.",
};

/** The answers follow the billing rules in lib/cards.ts and lib/actions.ts. */
const QUESTIONS = [
  ["Is my card safe?", "Yes. You type it on a secure page from Paystack, the payment company. We never see or keep the full number."],
  ["Will you tell me before you charge my card?", "Yes. We email you a few days before each monthly payment."],
  ["Can I cancel?", "Yes, at any time, on this page or the pricing page. Your account goes back to the free trial straight away, even if the month isn't over, and we don't charge the card again."],
  ["What happens if a payment doesn't go through?", `We try up to ${MOST_TRIES} times and email you. You can't upload anything new until you pay, but your clients' links keep working.`],
  ["Can I pay in dollars?", "Not by card yet. Cards are charged in naira."],
];

export default async function CardPage({ searchParams }: { searchParams: Promise<{ problem?: string | string[] }> }) {
  const user = await requireUser();
  const offer = cardOffer(user);
  if (!offer) redirect("/pricing");
  const { problem } = await searchParams;
  const plan = getPlan(offer.plan);
  const card = user.requested_plan ? undefined : cardOf(user.id);
  const price = naira(plan.price);
  const nextCharge = formatDay(offer.now ? firstMonthEnds(user, plan.id) : user.plan_until!);
  const failed = card && card.failures > 0;
  return (
    <>
      <Band user={user}>
        <div className="stack">
          <h1>{card ? <>Your <em>card</em></> : <>Pay for <em>{plan.name}</em></>}</h1>
          <p className="lead">
            {offer.now ? "Your plan starts as soon as you pay." : card ? `This card pays for your ${plan.name} plan every month.` : `Add a card to keep your ${plan.name} plan going every month.`}
          </p>
        </div>
      </Band>
      <main className="wrap page">
        {typeof problem === "string" && Object.hasOwn(PROBLEMS, problem) && <p role="status" className="panel stopped">{PROBLEMS[problem]}</p>}
        {cardsAreTest() && <p className="panel test-note">Test mode: no real money moves. Only Paystack&apos;s test cards work.</p>}
        <div className="pay-cards">
          <PlanCard plan={plan} price={price} />
          {card && (
            <section className="plan">
              <h2>Your card</h2>
              <div className="bank-card">
                <span>{card.brand}</span>
                <b><span className="sr-only">Card ending in {card.last4}</span><span aria-hidden>&bull;&bull;&bull;&bull; {card.last4}</span></b>
                <span>{/^\d+\/\d+$/.test(card.expires) ? `Expires ${card.expires}` : ""}</span>
              </div>
              {failed ? (
                <p className="error">We couldn&apos;t charge {price} to this card. {card.failures < MOST_TRIES ? `We will try again on ${formatDay(card.next_try)}, or you can use another card now.` : "We won't try it again. Add another card to carry on uploading."}</p>
              ) : isOverdue(user) ? <p>We are charging {price} to this card now. This can take a few minutes.</p> : <p>We will charge {price} on {nextCharge}, then every month until you cancel.</p>}
              <div className="row">
                <ConfirmButton action={forgetCard} message={`Remove this card? We won't charge it again. ${plan.name} will stop ${isOverdue(user) ? "until you pay" : `on ${nextCharge} unless you pay another way`}.`} className="link-button">Remove card</ConfirmButton>
                <CancelPlan user={user} />
              </div>
            </section>
          )}
          {(!card || failed || !isOverdue(user)) && (
            <section className="plan pay-now">
              <h2>{card ? "Use a different card" : "What you will pay"}</h2>
              <dl>
                <div><dt><b>Today</b>{offer.now ? "One month" : "To check your card. We send it back to you."}</dt><dd>{offer.now ? price : naira(CHECK)}</dd></div>
                <div><dt><b>{nextCharge}</b>Then every month until you cancel</dt><dd>{price}</dd></div>
              </dl>
              <Carried user={user} plan={plan.id} />
              <StateForm action={addCard} submit={offer.now ? `Pay ${price} by card` : "Add card"} />
              <p className="small muted">You type your card on a secure page from Paystack. We never see the full number.</p>
            </section>
          )}
        </div>
        <div className="row">
          <Link href="/dashboard">Back to your galleries</Link>
          {(offer.now || !card) && <Link href="/pay">Pay by bank transfer instead</Link>}
          {user.requested_plan && <form action={withdrawRequest}><button className="link-button">{isPaidPlan(user.plan) ? `Stay on ${getPlan(user.plan).name} instead` : "I don't want this plan"}</button></form>}
        </div>
        <Questions title="Questions about paying by card" list={QUESTIONS} />
      </main>
      <Footer user={user} />
    </>
  );
}