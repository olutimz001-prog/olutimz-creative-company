import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuthField } from "@/components/auth-fields";
import { AuthLayout } from "@/components/auth-layout";
import { StateForm } from "@/components/forms";
import { forgotPassword } from "@/lib/actions";
import { emailReady } from "@/lib/email";

export const metadata = { title: "Forgot password" };

export default async function Forgot() {
  await connection(); // checked on every visit, not once when the site is built
  if (!emailReady()) redirect("/login");
  return (
    <AuthLayout title="Forgot your password?" intro="We'll email you a link to choose a new one.">
      <StateForm action={forgotPassword} submit="Email me a link">
        <AuthField label="Email address" icon="mail" name="email" type="email" autoComplete="email" placeholder="Enter your email" />
      </StateForm>
      <p><Link href="/login">Back to log in</Link></p>
    </AuthLayout>
  );
}
