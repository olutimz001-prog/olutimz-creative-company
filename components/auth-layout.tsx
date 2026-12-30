import { Logo } from "@/components/logo";
import Link from "next/link";
import { HeroCamera } from "@/components/hero-camera";

/** Log in and sign up: one full scene with the camera hanging still, and the form on a card. */
export function AuthLayout({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <main className="stage-panel auth-scene">
      <div className="auth-copy">
        <Logo />
        <p className="auth-line">Every shoot, delivered.</p>
        <p className="auth-intro">{intro}</p>
      </div>
      <HeroCamera still />
      <section className="auth-card">
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  );
}
