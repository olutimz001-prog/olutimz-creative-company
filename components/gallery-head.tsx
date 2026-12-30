import Link from "next/link";
import { CopyLink } from "@/components/forms";
import { Band } from "@/components/topbar";
import { setPublished } from "@/lib/actions";
import type { Gallery, User } from "@/lib/db";

const TABS = [["", "Photos"], ["/design", "Design"], ["/settings", "Settings"], ["/activity", "Activity"]] as const;

/** The top of every page about one gallery: its name, sharing, and the four sections. */
export function GalleryHead({ user, gallery, tab, cover }: { user: User; gallery: Gallery; tab: (typeof TABS)[number][1]; cover?: string }) {
  const link = `/g/${gallery.slug}`;
  return (
    <>
      <Band user={user}>
        <div className="band-split">
          <div className="stack">
            <Link href="/dashboard" className="back">All galleries</Link>
            <h1>{gallery.title}</h1>
            <div className="share">
              <p>
                <span className={gallery.published ? "chip live" : "chip"}>{gallery.published ? "Shared with clients" : "Draft, only you can see it"}</span>
                <span className="small">{link}</span>
              </p>
              <div className="row">
                <form action={setPublished.bind(null, gallery.id, !gallery.published)}>
                  <button className={gallery.published ? "button ghost" : "button primary"}>{gallery.published ? "Stop sharing" : "Share with clients"}</button>
                </form>
                {gallery.published ? <CopyLink path={link} /> : null}
                <Link href={link} target="_blank" className="button ghost">Preview</Link>
              </div>
            </div>
          </div>
          {cover && <img className="band-cover" src={`/api/files/${cover}?v=preview`} alt="" />}
        </div>
      </Band>
      <nav className="tabs" aria-label="Gallery">
        {TABS.map(([path, name]) => <Link key={name} href={`/dashboard/galleries/${gallery.id}${path}`} aria-current={name === tab ? "page" : undefined}>{name}</Link>)}
      </nav>
    </>
  );
}

/** Groups on one page, with a list of them at the side on wide screens. */
export function Groups({ names, children }: { names: readonly (readonly [string, string])[]; children: React.ReactNode }) {
  return (
    <div className="groups">
      <nav aria-label="On this page">{names.map(([id, name]) => <a key={id} href={`#${id}`}>{name}</a>)}</nav>
      <div className="stack">{children}</div>
    </div>
  );
}
