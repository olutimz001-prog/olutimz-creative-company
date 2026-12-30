import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { contactEmail } from "@/lib/contact";
import type { User } from "@/lib/db";

export function Footer({ user }: { user?: User }) {
  const email = contactEmail();
  return (
    <footer className="home-foot">
      <span>{APP_NAME}</span>
      {email && <a href={`mailto:${email}`}>{email}</a>}
      <Link href="/pricing">Pricing</Link>
      <Link href="/privacy">Privacy</Link>
      <Link href="/terms">Terms</Link>
      {!user && <Link href="/login">Log in</Link>}
    </footer>
  );
}