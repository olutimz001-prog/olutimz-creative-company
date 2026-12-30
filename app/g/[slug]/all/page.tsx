import Link from "next/link";
import { redirect } from "next/navigation";
import { BackToTop } from "@/components/back-to-top";
import { OwnerNote } from "@/components/owner-note";
import { Wall } from "@/components/wall";
import { galleryMetadata, hasImage, openGallery, ratioOf, readyMedia } from "@/lib/client-gallery";
import { APP_NAME } from "@/lib/config";
import { all } from "@/lib/db";
import { designData, designOf } from "@/lib/design";
import { visitorOf } from "@/lib/visitors";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> };

export const generateMetadata = async ({ params }: Props) => galleryMetadata((await params).slug);

/** Every photo and video in the gallery. */
export default async function AllPictures({ params, searchParams }: Props) {
  const { gallery, access, canDownload } = await openGallery((await params).slug);
  const front = `/g/${gallery.slug}`;
  if (access === "locked") redirect(front); // which asks for the password
  const media = readyMedia(gallery.id);
  if (media.length === 0) redirect(front);
  const design = designOf(gallery);
  const visitor = await visitorOf(gallery.id);

  return (
    <div className="client" {...designData(design)}>
      {access === "owner" && !(await searchParams).preview && <OwnerNote gallery={gallery} />}
      <header className="stage-panel band all-head">
        <div className="stack">
          <Link href={front} className="back">Back</Link>
          <h1>{gallery.title}</h1>
        </div>
        {canDownload && <a className="button ghost" href={`/api/g/${gallery.slug}/zip`}>Download all</a>}
      </header>
      <main>
        <Wall
          canDownload={canDownload}
          canLike={!!gallery.allow_favorites}
          liked={visitor ? all<{ media_id: string }>("SELECT media_id FROM favorites WHERE visitor_id = ?", visitor.id).map((f) => f.media_id) : []}
          sharp={design.grid === "large"}
          items={media.map((m) => ({ id: m.id, kind: m.kind, name: m.filename, ratio: ratioOf(m), hasImage: hasImage(m) }))}
        />
      </main>
      <footer className="foot small muted">Shared with {APP_NAME}. <Link href="/privacy">Privacy</Link></footer>
      <BackToTop />
    </div>
  );
}
