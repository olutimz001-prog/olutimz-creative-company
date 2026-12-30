import { Logo } from "@/components/logo";
import { MenuButton } from "@/components/menu-button";
import Link from "next/link";
import { logOut } from "@/lib/actions";
import type { User } from "@/lib/db";

/** The dark panel at the top of every inside page: the menu, then the page's own heading. */
export function Band({ user, children }: { user?: User; children: React.ReactNode }) {
  return (
    <div className="stage-panel band">
      <header className="stage-nav">
        <Logo />
        <MenuButton />
        <nav className="pill" aria-label="Main">
          {user?.role === "admin" && <Link href="/admin">Admin</Link>}
          {user && <Link href="/dashboard">Galleries</Link>}
          {user?.role !== "admin" && <Link href="/pricing">{user ? "Plans" : "Pricing"}</Link>}
          {!user && <Link href="/login">Log in</Link>}
        </nav>
        {user ? (
          <form action={logOut}><button className="button ghost">Log out</button></form>
        ) : (
          <Link href="/signup" className="button primary">Create account</Link>
        )}
      </header>
      <div className="band-body">{children}</div>
    </div>
  );
}
