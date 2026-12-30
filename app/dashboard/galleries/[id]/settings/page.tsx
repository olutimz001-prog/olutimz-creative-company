import { notFound } from "next/navigation";
import { ConfirmButton, PasswordSetting, StateForm } from "@/components/forms";
import { GalleryHead, Groups } from "@/components/gallery-head";
import { removeGallery, updateGallery } from "@/lib/actions";
import { ownedGallery, requireUser } from "@/lib/auth";

export const metadata = { title: "Gallery settings" };

const GROUPS = [["general", "General"], ["privacy", "Privacy"], ["downloads", "Downloads"], ["favourites", "Favourites"], ["delete", "Delete"]] as const;

export default async function GallerySettings({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const gallery = ownedGallery(user, (await params).id);
  if (!gallery) notFound();
  return (
    <>
      <GalleryHead user={user} gallery={gallery} tab="Settings" />
      <main className="wrap page">
        <Groups names={GROUPS}>
          <StateForm action={updateGallery.bind(null, gallery.id)} submit="Save settings">
            <section id="general" className="panel stack">
              <h2>General</h2>
              <label className="field">Title<input name="title" defaultValue={gallery.title} maxLength={100} required /></label>
              <label className="field">Event date<input name="event_date" type="date" defaultValue={gallery.event_date ?? ""} /></label>
              <label className="field">Message to your client<textarea name="description" rows={4} maxLength={1000} defaultValue={gallery.description} /></label>
            </section>
            <section id="privacy" className="panel stack">
              <h2>Privacy</h2>
              {/* The key resets the password box after the password is added or removed. */}
              <PasswordSetting key={gallery.password_hash ?? "none"} hasPassword={!!gallery.password_hash} />
              <div>
                <label className="check"><input type="checkbox" name="ask_email" defaultChecked={!!gallery.ask_email} /> Ask for an email before the gallery opens</label>
                <p className="small muted">You see who visited, liked and downloaded under Activity.</p>
              </div>
            </section>
            <section id="downloads" className="panel stack">
              <h2>Downloads</h2>
              <div>
                <label className="check"><input type="checkbox" name="allow_downloads" defaultChecked={!!gallery.allow_downloads} /> Let clients download</label>
                <p className="small muted">They can save one picture at a time or the whole gallery, in full quality.</p>
              </div>
            </section>
            <section id="favourites" className="panel stack">
              <h2>Favourites</h2>
              <div>
                <label className="check"><input type="checkbox" name="allow_favorites" defaultChecked={!!gallery.allow_favorites} /> Let clients pick favourites</label>
                <p className="small muted">Clients press a heart on the pictures they like. You both see the list.</p>
              </div>
            </section>
          </StateForm>
          <section id="delete" className="panel stack">
            <h2>Delete gallery</h2>
            <p>This removes the gallery with all its photos, videos and activity. It can&apos;t be undone.</p>
            <ConfirmButton action={removeGallery.bind(null, gallery.id)} message={`Delete "${gallery.title}" and all its photos and videos? This can't be undone.`} className="button danger">Delete gallery</ConfirmButton>
          </section>
        </Groups>
      </main>
    </>
  );
}
