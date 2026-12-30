import Link from "next/link";
import { AuthField } from "@/components/auth-fields";
import { AuthLayout } from "@/components/auth-layout";
import { StateForm } from "@/components/forms";
import { resetPassword } from "@/lib/actions";
import { linkWorks } from "@/lib/email";

export const metadata = { title: "Choose a new password", referrer: "no-referrer" as const };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !linkWorks(token, "reset")) {
    return (
      <AuthLayout title="This link doesn't work any more" intro="It may have expired, or it was already used.">
        <Link href="/forgot" className="button primary">Get a new link</Link>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Choose a new password" intro="You'll be logged out everywhere, then log in with the new one.">
      <StateForm action={resetPassword.bind(null, token)} submit="Save new password">
        <AuthField label="New password" icon="lock" name="password" type="password" autoComplete="new-password" minLength={8} placeholder="8 or more characters" />
      </StateForm>
    </AuthLayout>
  );
}
