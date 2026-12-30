import Link from "next/link";
import { AuthField } from "@/components/auth-fields";
import { StateForm } from "@/components/forms";
import { OwnerNote } from "@/components/owner-note";
import { unlockGallery } from "@/lib/actions";
import { galleryNeeds } from "@/lib/auth";
import { galleryMetadata, hasImage, openGallery, ratioOf, readyMedia } from "@/lib/client-gallery";
import { formatDate } from "@/lib/config";
import { designData, designOf, focusOf, focusStyle } from "@/lib/design";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> };

export const generateMetadata = async ({ params }: Props) => galleryMetadata((await params).slug);

/** What a client sees first: the cover photo across the whole screen. All the pictures, and the downloads, are one click away, in ./all. */
export default async function GalleryCover({ params, searchParams }: Props) {
  const { gallery, access } = await openGallery((await params).slug);

  if (access === "locked") {
    const needs = await galleryNeeds(gallery);
    return (
      <main className="stage-panel locked">
        <div className="stack">
          <p className="kicker">{gallery.studio}</p>
          <h1>{gallery.title}</h1>
          <p>{needs.password ? `This gallery is private. Enter ${needs.email ? "your email and " : ""}the password from your photographer.` : "Enter your email to open this gallery."}{needs.email && <> Your photographer will see your email. <Link href="/privacy">How we use it</Link></>}</p>
        </div>
        <StateForm action={unlockGallery.bind(null, gallery.slug)} submit="Open gallery">
          {needs.email && <AuthField label="Email address" icon="mail" name="email" type="email" autoComplete="email" maxLength={200} />}
          {needs.password && <AuthField label="Password" icon="lock" name="password" type="password" autoComplete="off" />}
        </StateForm>
      </main>
    );
  }

  const media = readyMedia(gallery.id);
  const cover = media.find((m) => m.id === gallery.cover_media_id) ?? media.find(hasImage);
  const photos = media.filter((m) => m.kind === "photo").length;
  const videos = media.length - photos;
  const count = (n: number, word: string) => n > 0 && `${n} ${word}${n === 1 ? "" : "s"}`;

  return (
    <div className="client" {...designData(designOf(gallery))}>
      {access === "owner" && !(await searchParams).preview && <OwnerNote gallery={gallery} />}
      <main className="stage-panel">
        {cover && (
          <div className="cover-photo" style={focusStyle(focusOf(gallery, cover.id), ratioOf(cover)) as React.CSSProperties}>
            <img src={`/api/files/${cover.id}?v=preview`} alt="" fetchPriority="high" />
          </div>
        )}
        <p className="brand">{gallery.studio}</p>
        <div className="cover-words">
          <div className="stage-copy">
            <h1>{gallery.title}</h1>
            {(gallery.event_date || media.length > 0) && (
              <p className="cover-facts">
                {gallery.event_date && <span>{formatDate(gallery.event_date)}</span>}
                {media.length > 0 && <span>{[count(photos, "photo"), count(videos, "video")].filter(Boolean).join(", ")}</span>}
              </p>
            )}
            {gallery.description && <p className="lead">{gallery.description}</p>}
            {media.length === 0 && <p>Nothing here yet. Your photographer is still adding to this gallery.</p>}
          </div>
          {media.length > 0 && <Link className="button primary view-all" href={`/g/${gallery.slug}/all`}>{photos > 0 ? "View images" : "View videos"}</Link>}
        </div>
      </main>
    </div>
  );
}
