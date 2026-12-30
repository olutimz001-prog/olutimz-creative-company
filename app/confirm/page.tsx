import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthField } from "@/components/auth-fields";
import { AuthLayout } from "@/components/auth-layout";
import { StateForm } from "@/components/forms";
import { confirmEmail, resendConfirmation } from "@/lib/actions";
import { currentUser } from "@/lib/auth";
import { linkWorks, mustConfirm } from "@/lib/email";

export const metadata = { title: "Confirm your email", referrer: "no-referrer" as const };

export default async function Confirm({ searchParams }: { searchParams: Promise<{ token?: string | string[]; done?: string }> }) {
  const { token, done } = await searchParams;
  const user = await currentUser();
  if (done) {
    return (
      <AuthLayout title="Your email is confirmed" intro="You're ready to upload and share.">
        <Link href={user ? "/dashboard" : "/login"} className="button primary">{user ? "Go to your galleries" : "Log in"}</Link>
      </AuthLayout>
    );
  }
  if (typeof token === "string" && linkWorks(token, "confirm")) {
    return (
      <AuthLayout title="Confirm your email" intro="One press and you're ready to upload.">
        <form action={confirmEmail.bind(null, token)}><button className="button primary wide-button">Confirm my email</button></form>
      </AuthLayout>
    );
  }
  if (!user) {
    if (!token) redirect("/login");
    return (
      <AuthLayout title="This link doesn't work any more" intro="It may have expired, or it was already used.">
        <p><Link href="/login">Log in</Link> to get a new one.</p>
      </AuthLayout>
    );
  }
  if (!mustConfirm(user)) redirect("/dashboard");
  return (
    <AuthLayout title={token ? "This link doesn't work any more" : "Check your email"} intro="Confirm your email so you can upload and share.">
      <p>{token ? "Send yourself a new one." : <>We sent a link to <strong>{user.email}</strong>. Press it to start uploading and sharing.</>} If the address is wrong, correct it here.</p>
      <StateForm action={resendConfirmation} submit="Send the link again">
        <AuthField label="Email address" icon="mail" name="email" type="email" autoComplete="email" defaultValue={user.email} />
      </StateForm>
      <p><Link href="/dashboard">Back to your galleries</Link></p>
    </AuthLayout>
  );
}
