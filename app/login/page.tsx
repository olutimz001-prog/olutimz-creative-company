import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthField } from "@/components/auth-fields";
import { AuthLayout } from "@/components/auth-layout";
import { StateForm } from "@/components/forms";
import { logIn } from "@/lib/actions";
import { currentUser } from "@/lib/auth";
import { emailReady } from "@/lib/email";

export const metadata = { title: "Log in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ changed?: string }> }) {
  if (await currentUser()) redirect("/dashboard");
  const { changed } = await searchParams;
  return (
    <AuthLayout title="Log in to your account" intro="Welcome back. Your galleries are waiting.">
      {changed && <p role="status">Your password is changed. Log in with the new one.</p>}
      <StateForm action={logIn} submit="Log in">
        <AuthField label="Email address" icon="mail" name="email" type="email" autoComplete="email" placeholder="Enter your email" />
        <AuthField label="Password" icon="lock" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" />
      </StateForm>
      {emailReady() && <p><Link href="/forgot">Forgot your password?</Link></p>}
      <p>New here? <Link href="/signup">Create an account</Link></p>
    </AuthLayout>
  );
}
