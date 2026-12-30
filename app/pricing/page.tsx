import Link from "next/link";
import { CancelPlan } from "@/components/plan-notice";
import { CurrencySwitch } from "@/components/currency-switch";
import { Footer } from "@/components/footer";
import { Band } from "@/components/topbar";
import { requestPlan } from "@/lib/actions";
import { currentUser } from "@/lib/auth";
import { APP_NAME, formatBytes } from "@/lib/config";
import { getCurrency } from "@/lib/currency";
import { cardsReady } from "@/lib/paystack";
import { getPlan, PLANS, videoTime } from "@/lib/plans";

export const metadata = { title: "Pricing" };

/** The answers follow the billing rules in lib/plans.ts and lib/actions.ts. */
const questions = (trial: string, minutes: string, card: boolean) => [
  ["How do I pay?", card ? "By card or bank transfer. With a card, your plan starts straight away. The card is charged in naira every month until you cancel. We email you before each payment. With a bank transfer, you send the money and a picture of the transfer, and your plan starts when we confirm it has arrived." : "By bank transfer. Choose a plan, send the amount to the account we show you, then upload a picture of the transfer. Your plan starts when we confirm the money has arrived."],
  ["Can I try it before I pay?", `Yes. A new account starts on the free trial, with ${trial} of storage and ${minutes} of video. You don't need a card for it. You pay when you choose a bigger plan.`],
  ["What happens if I don't pay for the next month?", "You can't upload anything new until you pay. Your clients' links keep working. We keep all your files for 2 months. After that we delete the oldest ones that don't fit in the free space, and we email you several times before."],
  ["Can I cancel?", `Yes, at any time. Your account goes straight back to the free trial, with ${trial} of storage. If you have more than ${trial}, you need to remove some files before you can upload again. After 2 months we delete the oldest ones that don't fit, and we email you several times before.`],
  ["Can I change my plan in the middle of a month?", "Yes. You pay for the new plan and it starts straight away. Days you already paid for on the old plan are not lost: we add days worth the same amount to your first month."],
  ["Do my clients need an account?", "No. They open the link you send them on any phone or computer."],
];

export default async function Pricing() {
  const user = await currentUser();
  const { currency, money } = await getCurrency();
  const free = getPlan("free");
  return (
    <>
      <Band user={user}>
        <div className="stack">
          <h1>Plans for <em>photographers</em></h1>
          <p className="lead">Every plan includes unlimited galleries, password protection and full-resolution downloads.</p>
          {user?.requested_plan && (
            <p role="status" className="notice">
              {cardsReady() ? (
                <>You chose <strong>{getPlan(user.requested_plan).name}</strong>. It starts as soon as you pay by card. <Link href="/card">Pay now</Link></>
              ) : (
                <>You asked for the <strong>{getPlan(user.requested_plan).name}</strong> plan. {APP_NAME} will switch it on once your payment is confirmed. <Link href="/pay">See how to pay</Link></>
              )}
            </p>
          )}
        </div>
      </Band>
      <main className="wrap page">
        <CurrencySwitch currency={currency} />
        <div className="plans">
          {PLANS.filter((p) => p.price > 0).map((p) => (
            <section key={p.id} className="plan">
              <h2>{p.name}</h2>
              <p><span className="price">{money(p.price)}</span> <span className="muted">a month</span></p>
              <ul>
                <li>{formatBytes(p.storage)} of storage</li>
                <li>{videoTime(p.videoMinutes)} of video</li>
                <li>Video playback in {p.maxVideo > 1920 ? "up to 4K" : "HD"}</li>
              </ul>
              {!user ? (
                <Link className="button primary" href={`/signup?plan=${p.id}`}>Choose {p.name}</Link>
              ) : user.role === "admin" ? null : user.plan === p.id ? (
                <div className="stack"><span className="button" aria-current="true">Your plan</span><CancelPlan user={user} /></div>
              ) : user.requested_plan === p.id ? (
                cardsReady() ? <Link className="button primary" href="/card">Pay for {p.name}</Link> : <span className="button">Requested</span>
              ) : (
                <form action={requestPlan.bind(null, p.id)}><button className="button primary">Choose {p.name}</button></form>
              )}
            </section>
          ))}
        </div>
        <p className="muted">New accounts start free, with {formatBytes(free.storage)} of storage and {videoTime(free.videoMinutes)} of video.</p>
        <section className="faq">
          <h2>Questions about plans</h2>
          {questions(formatBytes(free.storage), videoTime(free.videoMinutes), cardsReady()).map(([question, answer]) => (
            <details key={question}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </section>
      </main>
      <Footer user={user} />
    </>
  );
}
