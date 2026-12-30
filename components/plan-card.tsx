import Link from "next/link";
import { formatBytes } from "@/lib/config";
import { videoTime, type PLANS } from "@/lib/plans";

/** The plan being paid for, looking the same as on the pricing page. */
export function PlanCard({ plan, price }: { plan: (typeof PLANS)[number]; price: string }) {
  return (
    <section className="plan">
      <h2>{plan.name}</h2>
      <p><span className="price">{price}</span> <span className="muted">a month</span></p>
      <ul>
        <li>{formatBytes(plan.storage)} of storage</li>
        <li>{videoTime(plan.videoMinutes)} of video</li>
        <li>Video playback in {plan.maxVideo > 1920 ? "up to 4K" : "HD"}</li>
      </ul>
      <Link href="/pricing" className="button">See other plans</Link>
    </section>
  );
}

export function Questions({ title, list }: { title: string; list: string[][] }) {
  return (
    <section className="faq">
      <h2>{title}</h2>
      {list.map(([question, answer]) => (
        <details key={question}>
          <summary>{question}</summary>
          <p>{answer}</p>
        </details>
      ))}
    </section>
  );
}