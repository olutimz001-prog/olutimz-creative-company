import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthField } from "@/components/auth-fields";
import { AuthLayout } from "@/components/auth-layout";
import { StateForm } from "@/components/forms";
import { signUp } from "@/lib/actions";
import { currentUser } from "@/lib/auth";
import { getCurrency } from "@/lib/currency";
import { cardsReady } from "@/lib/paystack";
import { getPlan, isPaidPlan } from "@/lib/plans";

export const metadata = { title: "Create account" };

export default async function SignUp({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  if (await currentUser()) redirect("/dashboard");
  const { plan: id } = await searchParams;
  const plan = typeof id === "string" && isPaidPlan(id) ? getPlan(id) : undefined;
  const { money } = await getCurrency();
  return (
    <AuthLayout title="Create your photographer account" intro={plan ? `You chose ${plan.name}, ${money(plan.price)} a month. ${cardsReady() ? "You pay by card next, and your plan starts straight away." : "You start on the free trial until your payment is confirmed."}` : "It's free to start, and your clients never need an account."}>
      <StateForm action={signUp} submit="Create account">
        {plan && <input type="hidden" name="plan" value={plan.id} />}
        <AuthField label="Your name or studio name" icon="person" name="name" type="text" autoComplete="organization" maxLength={80} placeholder="Enter your name" />
        <AuthField label="Email address" icon="mail" name="email" type="email" autoComplete="email" placeholder="Enter your email" />
        <AuthField label="Password" icon="lock" name="password" type="password" autoComplete="new-password" minLength={8} placeholder="8 or more characters" />
      </StateForm>
      <p className="small">By creating an account you agree to our <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy</Link> pages.</p>
      <p>Already have an account? <Link href="/login">Log in</Link></p>
    </AuthLayout>
  );
}
