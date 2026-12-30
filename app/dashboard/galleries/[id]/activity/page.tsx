import Link from "next/link";
import { notFound } from "next/navigation";
import { GalleryHead, Groups } from "@/components/gallery-head";
import { ownedGallery, requireUser } from "@/lib/auth";
import { hasImage } from "@/lib/client-gallery";
import { APP_NAME, formatMoment } from "@/lib/config";
import { all, one, type Media } from "@/lib/db";
import type { Visitor } from "@/lib/visitors";

export const metadata = { title: "Gallery activity" };

const GROUPS = [["downloads", "Downloads"], ["favourites", "Favourites"], ["emails", "Email registrations"]] as const;
const SHOWN = 100;

type Download = { id: number; visitor_id: string | null; media_id: string | null; filename: string | null; created_at: number };

export default async function GalleryActivity({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const gallery = ownedGallery(user, (await params).id);
  if (!gallery) notFound();
  const visitors = all<Visitor>("SELECT * FROM visitors WHERE gallery_id = ? ORDER BY created_at, id", gallery.id);
  const downloads = all<Download>("SELECT * FROM downloads WHERE gallery_id = ? ORDER BY id DESC LIMIT ?", gallery.id, SHOWN);
  const downloaded = one<{ n: number }>("SELECT COUNT(*) AS n FROM downloads WHERE gallery_id = ?", gallery.id)!.n;
  const likes = all<Media & { visitor_id: string }>(
    "SELECT m.*, f.visitor_id FROM favorites f JOIN media m ON m.id = f.media_id WHERE m.gallery_id = ? ORDER BY f.created_at DESC",
    gallery.id,
  );
  const registered = visitors.filter((v) => v.email && !v.user_id).reverse();

  // Clients who gave no email are told apart by a number.
  const names = new Map<string, string>();
  let count = 0;
  for (const v of visitors) names.set(v.id, v.user_id === user.id ? "You" : v.user_id ? APP_NAME : v.email ?? `Client ${++count}`);
  const nameOf = (id: string | null) => names.get(id ?? "") ?? "A client";
  const fans = [...new Set(likes.map((l) => l.visitor_id))].map((id) => ({ id, pictures: likes.filter((l) => l.visitor_id === id) }));

  return (
    <>
      <GalleryHead user={user} gallery={gallery} tab="Activity" />
      <main className="wrap page">
        <Groups names={GROUPS}>
          {!gallery.ask_email && visitors.length > 0 && (
            <p>Clients who gave no email show as numbers. To see who they are, <Link href={`/dashboard/galleries/${gallery.id}/settings#privacy`}>ask for an email</Link> before the gallery opens.</p>
          )}
          <section id="downloads" className="panel stack">
            <h2>Downloads <span className="muted">{downloaded}</span></h2>
            {downloads.length === 0 ? <p className="muted">{gallery.allow_downloads ? "Nobody has downloaded anything yet." : "Downloads are off for this gallery."}</p> : (
              <ul className="log">
                {downloads.map((d) => (
                  <li key={d.id}>
                    <span><strong>{nameOf(d.visitor_id)}</strong> downloaded {d.filename ?? "the whole gallery"}</span>
                    <time className="small muted">{formatMoment(d.created_at)}</time>
                  </li>
                ))}
              </ul>
            )}
            {downloaded > SHOWN && <p className="small muted">Showing the latest {SHOWN}.</p>}
          </section>
          <section id="favourites" className="panel stack">
            <h2>Favourites <span className="muted">{likes.length}</span></h2>
            {fans.length === 0 ? <p className="muted">{gallery.allow_favorites ? "Pictures your clients like will show here." : "Favourites are off for this gallery."}</p> : fans.map((fan) => (
              <div key={fan.id} className="fan-list">
                <p><strong>{nameOf(fan.id)}</strong> liked {fan.pictures.length === 1 ? "1 picture" : `${fan.pictures.length} pictures`}</p>
                <ul>
                  {fan.pictures.map((m) => (
                    <li key={m.id}>
                      {hasImage(m) ? <img src={`/api/files/${m.id}?v=thumb`} alt="" loading="lazy" /> : <span className="no-pic">Video</span>}
                      <span className="small" title={m.filename}>{m.filename}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
          <section id="emails" className="panel stack">
            <h2>Email registrations <span className="muted">{registered.length}</span></h2>
            {registered.length === 0 ? <p className="muted">{gallery.ask_email ? "Nobody has registered yet." : "You aren't asking clients for an email."}</p> : (
              <ul className="log">
                {registered.map((v) => (
                  <li key={v.id}><strong>{v.email}</strong><time className="small muted">{formatMoment(v.created_at)}</time></li>
                ))}
              </ul>
            )}
          </section>
        </Groups>
      </main>
    </>
  );
}
