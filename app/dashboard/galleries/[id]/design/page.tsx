import { notFound } from "next/navigation";
import { DesignForm } from "@/components/design-form";
import { GalleryHead } from "@/components/gallery-head";
import { updateDesign } from "@/lib/actions";
import { ownedGallery, requireUser } from "@/lib/auth";
import { hasImage, ratioOf, readyMedia } from "@/lib/client-gallery";
import { designOf, focusOf } from "@/lib/design";

export const metadata = { title: "Gallery design" };

export default async function GalleryDesign({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const gallery = ownedGallery(user, (await params).id);
  if (!gallery) notFound();
  const pictures = readyMedia(gallery.id).filter(hasImage);
  const cover = pictures.find((m) => m.id === gallery.cover_media_id) ?? pictures[0];
  return (
    <>
      <GalleryHead user={user} gallery={gallery} tab="Design" />
      <main className="wrap page">
        <DesignForm
          action={updateDesign.bind(null, gallery.id)}
          title={gallery.title}
          link={`/g/${gallery.slug}`}
          design={designOf(gallery)}
          cover={cover?.id ?? ""}
          focus={focusOf(gallery, cover?.id)}
          pictures={pictures.map((m) => ({ id: m.id, name: m.filename, ratio: ratioOf(m) }))}
        />
      </main>
    </>
  );
}
