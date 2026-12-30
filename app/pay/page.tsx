import Link from "next/link";
import { redirect } from "next/navigation";
import { Carried } from "@/components/carried";
import { CurrencySwitch } from "@/components/currency-switch";
import { Footer } from "@/components/footer";
import { CopyText, PaymentProof } from "@/components/payment-proof";
import { PlanCard, Questions } from "@/components/plan-card";
import { Band } from "@/components/topbar";
import { withdrawRequest } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { cardOffer } from "@/lib/cards";
import { APP_NAME, formatDay } from "@/lib/config";
import { getCurrency } from "@/lib/currency";
import { bankDetails, lastPayment, payingFor } from "@/lib/payments";
import { getPlan, isPaidPlan } from "@/lib/plans";

export const metadata = { title: "Pay" };

const QUESTIONS = [
  ["When does my plan start?", "When we see your money in our bank account and confirm it. You can check this page to see if we have."],
  ["What should the picture show?", "The amount, the date and the account you sent it to. A screenshot from your bank app or a photo of the receipt is fine."],
  ["Do I need to do this every month?", "Yes. A bank transfer pays for one month. Before it ends, send the next payment here in the same way."],
];

export default async function Pay() {
  const user = await requireUser();
  const id = payingFor(user);
  if (user.role === "admin" || !id) redirect("/pricing");
  const plan = getPlan(id);
  const last = lastPayment(user.id);
  const { currency, money } = await getCurrency();
  const bank = bankDetails();
  const ready = currency === "NGN" ? bank.account_number : bank.dollar_details;
  const waiting = last?.status === "waiting";
  return (
    <>
      <Band user={user}>
        <div className="stack">
          <h1>{waiting ? <>We&apos;re checking your <em>payment</em></> : <>Pay for <em>{plan.name}</em></>}</h1>
          <p className="lead">{waiting ? `You sent proof of ${last.amount} for ${getPlan(last.plan).name} on ${formatDay(last.created_at)}. ${APP_NAME} will confirm it here.` : `${money(plan.price)} for one month.`}</p>
        </div>
      </Band>
      <main className="wrap page">
        {waiting ? (
          <div className="pay-cards">
            <PlanCard plan={getPlan(last.plan)} price={money(getPlan(last.plan).price)} />
            <section className="plan sent"><h2>What you sent</h2><img src={`/api/payments/${last.id}`} alt="The payment picture you sent" /><Link href="/dashboard" className="button">Back to your galleries</Link></section>
          </div>
        ) : (
          <>
            {last?.status === "rejected" && <p role="status" className="panel stopped">We couldn&apos;t find your last payment of {last.amount}. Check it with your bank, then send the proof again.</p>}
            {cardOffer(user) && <p className="panel">Want it to start straight away? <Link href="/card">Pay by card instead</Link></p>}
            <Carried user={user} plan={plan.id} />
            <CurrencySwitch currency={currency} />
            <div className="pay-cards">
              <PlanCard plan={plan} price={money(plan.price)} />
              <section className="plan">
                <h2>1. Send {money(plan.price)}</h2>
                {!ready ? (
                  <p>{currency === "USD" && bank.account_number ? "We can't take dollars yet. Switch to naira above to see our bank details." : `${APP_NAME} hasn't added its bank details yet. Please check back soon.`}</p>
                ) : currency === "USD" ? (
                  <p className="lines">{bank.dollar_details}</p>
                ) : (
                  <dl className="bank">
                    <div><dt>Bank</dt><dd>{bank.bank_name}</dd></div>
                    <div><dt>Account name</dt><dd>{bank.account_name}</dd></div>
                    <div><dt>Account number</dt><dd>{bank.account_number} <CopyText text={bank.account_number} /></dd></div>
                  </dl>
                )}
                {ready && <p className="small muted">Write your name, {user.name}, in the transfer note so we can match it.</p>}
              </section>
              {ready && <section className="plan"><h2>2. Send us the proof</h2><PaymentProof /></section>}
            </div>
            {user.requested_plan && (
              <form action={withdrawRequest}><button className="link-button">{isPaidPlan(user.plan) ? `Stay on ${getPlan(user.plan).name} instead` : "I don't want this plan"}</button></form>
            )}
          </>
        )}
        <Questions title="Questions about bank transfers" list={QUESTIONS} />
      </main>
      <Footer user={user} />
    </>
  );
}
