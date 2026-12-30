import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { BackToTop } from "@/components/back-to-top";
import { ConfirmButton } from "@/components/forms";
import { GalleryHead } from "@/components/gallery-head";
import { uploadsStopped } from "@/components/plan-notice";
import { Uploader } from "@/components/uploader";
import { removeMedia, setCover } from "@/lib/actions";
import { ownedGallery, requireUser } from "@/lib/auth";
import { formatBytes } from "@/lib/config";
import { getCurrency } from "@/lib/currency";
import { all, type Media } from "@/lib/db";

export const metadata = { title: "Gallery photos" };

const hasImage = (m: Media) => m.status === "ready" && (m.kind === "photo" || !!m.has_poster);

export default async function EditGallery({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const gallery = ownedGallery(user, (await params).id);
  if (!gallery) notFound();
  const media = all<Media>("SELECT * FROM media WHERE gallery_id = ? AND status <> 'uploading' ORDER BY created_at, id", gallery.id);
  const processing = media.some((m) => m.status === "processing");
  const cover = media.find((m) => m.id === gallery.cover_media_id) ?? media.find(hasImage);

  const stopped = uploadsStopped(user, (await getCurrency()).money);
  const note = (
    <>
      {processing && <p className="small muted" role="status">Preparing videos so they play on every device. Clients see each one when it&apos;s ready, and you can leave this page.</p>}
      {!gallery.cover_media_id && media.some(hasImage) && (
        <div className="to-design">
          <p><strong>Pick a cover photo.</strong> It&apos;s the first thing your client sees. For now, we&apos;re using your first picture.</p>
          <Link href={`/dashboard/galleries/${gallery.id}/design`} className="button">Pick a cover and design</Link>
        </div>
      )}
    </>
  );
  const tiles = media.map((m) => (
    <div key={m.id} className="item">
      <div className="frame">
        {hasImage(m) ? <img src={`/api/files/${m.id}?v=thumb`} alt={m.filename} loading="lazy" /> : <span className="small">{m.status === "processing" ? "Preparing video…" : "Video"}</span>}
        {gallery.cover_media_id === m.id && <span className="chip live">Cover</span>}
      </div>
      <div className="item-info">
        <p className="name" title={m.filename}>{m.filename}</p>
        <p className="small muted">{m.kind === "video" ? "Video" : "Photo"}, {formatBytes(m.size)}</p>
        {m.error && <p className="small error">{m.error}</p>}
        <div className="row between">
          {hasImage(m) && gallery.cover_media_id !== m.id ? (
            <form action={setCover.bind(null, m.id)}><button className="link-button">Use as cover</button></form>
          ) : <span />}
          <ConfirmButton action={removeMedia.bind(null, m.id)} message={`Delete ${m.filename}? This can't be undone.`} className="link-button danger">Delete</ConfirmButton>
        </div>
      </div>
    </div>
  ));

  return (
    <>
      {processing && <AutoRefresh />}
      <BackToTop />
      <GalleryHead user={user} gallery={gallery} tab="Photos" cover={cover?.id} />
      <main className="wrap page">
        {stopped ? (
          <>
            {stopped}
            {note}
            {media.length > 0 && <section className="items" aria-label="Photos and videos">{tiles}</section>}
          </>
        ) : <Uploader galleryId={gallery.id} hasFiles={media.length > 0} note={note}>{tiles}</Uploader>}
      </main>
    </>
  );
}
