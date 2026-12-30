import { Logo } from "@/components/logo";
import { MenuButton } from "@/components/menu-button";
import Link from "next/link";
import { HeroVideo } from "@/components/hero-video";
import { WaveText } from "@/components/wave-text";
import { logOut } from "@/lib/actions";
import type { User } from "@/lib/db";

/** The home page's opening panel, with its own menu in place of the usual top bar. */
export function Hero({ user }: { user?: User }) {
  return (
    <div className="stage-panel home">
      <HeroVideo />
      <header className="stage-nav">
        <Logo named />
        <MenuButton />
        <nav className="pill" aria-label="Main">
          <a href="#features">What it does</a>
          {user?.role === "admin" ? <Link href="/admin">Admin</Link> : <Link href="/pricing">Pricing</Link>}
          {user ? <form action={logOut}><button>Log out</button></form> : <Link href="/login">Log in</Link>}
        </nav>
        <Link href={user ? "/dashboard" : "/signup"} className="button primary">{user ? "Your galleries" : "Create account"}</Link>
      </header>
      <div className="home-body">
        <div className="stage-copy">
          <h1><WaveText lines={["Every shoot,", "delivered."]} /></h1>
          <p className="lead">Upload your photos and videos, then send your client one private link. They view and download everything, with no account needed.</p>
          <div className="row">
            <Link className="button primary" href={user ? "/dashboard" : "/signup"}>{user ? "Go to your galleries" : "Create your first gallery"}</Link>
            <Link className="button ghost" href="/pricing">See pricing</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
