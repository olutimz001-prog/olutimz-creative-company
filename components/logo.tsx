import Link from "next/link";
import { APP_NAME } from "@/lib/config";

/**
 * The company's logo, linking home. It is drawn in the text colour of whatever it sits on.
 * `named` writes the full company name underneath, for the home page.
 */
export function Logo({ named }: { named?: boolean }) {
  if (!named) return <Link href="/" className="brand logo" aria-label={`${APP_NAME}, home`} />;
  return (
    <Link href="/" className="brand logo-named" aria-label={`${APP_NAME}, home`}>
      <span className="logo" />
      <span>{APP_NAME}</span>
    </Link>
  );
}
