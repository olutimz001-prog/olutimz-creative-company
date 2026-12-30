import Link from "next/link";
import { CurrencySwitch } from "@/components/currency-switch";
import { Footer } from "@/components/footer";
import { Hero } from "@/components/hero";
import { HeroCamera } from "@/components/hero-camera";
import { Intro } from "@/components/intro";
import { DownloadPreview, LinkPreview, PasswordPreview, UploadPreview, VideoPreview } from "@/components/previews";
import { currentUser } from "@/lib/auth";
import { formatBytes } from "@/lib/config";
import { getCurrency } from "@/lib/currency";
import { PLANS, videoTime } from "@/lib/plans";

const FEATURES = [
  { title: "Upload photos and videos", text: "Full quality, up to 10 GB each. If your internet drops, the upload carries on from where it stopped.", preview: <UploadPreview /> },
  { title: "Keep it private", text: "Add a password to any gallery, and stop sharing it whenever you like.", preview: <PasswordPreview /> },
  { title: "Let clients download", text: "One picture at a time, or everything together. You choose whether downloads are allowed.", preview: <DownloadPreview /> },
  { title: "Videos that just play", text: "Every video is prepared for you, so it plays on any phone or computer.", preview: <VideoPreview /> },
];

const [free, ...paid] = PLANS;

export default async function Home() {
  const user = await currentUser();
  const { currency, money } = await getCurrency();
  const start = user ? "/dashboard" : "/signup";
  return (
    <>
      <Intro />
      <Hero user={user} />
      <main>
        <section id="features" className="show">
          <h2>Everything you need to hand over a shoot</h2>
          <div className="features">
            {FEATURES.map((f) => (
              <article key={f.title}>
                {f.preview}
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="steps-band">
          <div className="show">
            <h2>From your camera to your client in three steps</h2>
            <div className="steps-grid">
              <LinkPreview />
              <ol className="steps">
                <li><h3>Create a gallery</h3><p>Name it after the shoot and add your photos and videos.</p></li>
                <li><h3>Choose the settings</h3><p>Pick a cover, add a password, and write your client a message.</p></li>
                <li><h3>Send the link</h3><p>Your client opens it on any phone or computer.</p></li>
              </ol>
            </div>
          </div>
        </section>

        <section className="show">
          <h2>Start free, and pay when you need more space</h2>
          <div className="price-grid">
            <div className="free-plan">
              <h3>{free.name}</h3>
              <p className="price">Free</p>
              <p>{formatBytes(free.storage)} of storage and {videoTime(free.videoMinutes)} of video</p>
              <Link href={start} className="button primary">{user ? "Go to your galleries" : "Get started free"}</Link>
            </div>
            <div>
              <ul className="prices">
                {paid.map((p) => (
                  <li key={p.id}>
                    <Link href="/pricing">
                      <h3>{p.name}</h3>
                      <p>{formatBytes(p.storage)} of storage, {videoTime(p.videoMinutes)} of video</p>
                      <p className="cost"><span className="price">{money(p.price)}</span> a month</p>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="row between">
                <Link href="/pricing" className="button">Compare plans</Link>
                <CurrencySwitch currency={currency} />
              </div>
            </div>
          </div>
        </section>
        <section className="stage-panel closing">
          <div className="stage-copy">
            <h2>Your next shoot is ready to send</h2>
            <p className="lead">Set up your first gallery in a few minutes.</p>
            <Link href={start} className="button primary">{user ? "Go to your galleries" : "Get started free"}</Link>
          </div>
          <HeroCamera />
        </section>
      </main>
      <Footer user={user} />
    </>
  );
}
