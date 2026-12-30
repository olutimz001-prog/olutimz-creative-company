import Link from "next/link";
import { StateForm } from "@/components/forms";
import { GalleryList } from "@/components/gallery-list";
import { planLine, uploadsStopped } from "@/components/plan-notice";
import { Band } from "@/components/topbar";
import { createGallery } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { cardOf, cardOffer } from "@/lib/cards";
import { formatBytes, formatDate } from "@/lib/config";
import { getCurrency } from "@/lib/currency";
import { all, storageUsed, videoSecondsUsed, type Gallery } from "@/lib/db";
import { focusOf } from "@/lib/design";
import { payingFor } from "@/lib/payments";
import { getPlan } from "@/lib/plans";

export const metadata = { title: "Galleries" };

type Row = Gallery & { photos: number; videos: number; cover: string | null };

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const contents = (g: Row) => [g.photos && count(g.photos, "photo"), g.videos && count(g.videos, "video")].filter(Boolean).join(", ") || "Empty";

const spot = (g: Row) => {
  const { x, y } = focusOf(g, g.cover);
  return `${x}% ${y}%`;
};

export default async function Dashboard() {
  const user = await requireUser();
  const { money } = await getCurrency();
  const plan = getPlan(user.plan);
  const used = storageUsed(user.id);
  const minutes = Math.ceil(videoSecondsUsed(user.id) / 60);
  const galleries = all<Row>(
    `SELECT g.*,
       (SELECT COUNT(*) FROM media WHERE gallery_id = g.id AND status = 'ready' AND kind = 'photo') AS photos,
       (SELECT COUNT(*) FROM media WHERE gallery_id = g.id AND status = 'ready' AND kind = 'video') AS videos,
       COALESCE(g.cover_media_id, (SELECT id FROM media WHERE gallery_id = g.id AND status = 'ready' AND (kind = 'photo' OR has_poster) ORDER BY created_at, id LIMIT 1)) AS cover
     FROM galleries g WHERE g.user_id = ? ORDER BY g.created_at DESC`,
    user.id,
  );
  const percent = (n: number, of: number) => `${Math.min(100, (n / Math.max(1, of)) * 100)}%`;
  return (
    <>
      <Band user={user}>
        <div className="band-split">
          <div className="stack">
            <h1>Welcome, <em>{user.name}</em></h1>
            <StateForm action={createGallery} submit="Create gallery" className="new-gallery">
              <label className="field">Start a new gallery<input name="title" maxLength={100} placeholder="Ada and Tunde's wedding" required /></label>
            </StateForm>
          </div>
          {user.role === "admin" ? (
            <div className="usage"><p>Company account: free, with no limits.</p><p>{formatBytes(used)} of storage and {minutes} video minutes used so far.</p></div>
          ) : <div className="usage">
            <div><span>{formatBytes(used)} of {formatBytes(user.storage_limit)} used</span><div className="meter"><span style={{ width: percent(used, user.storage_limit) }} /></div></div>
            <div><span>{minutes} of {plan.videoMinutes} video minutes used</span><div className="meter"><span style={{ width: percent(minutes, plan.videoMinutes) }} /></div></div>
            <p>{planLine(user, money)} <Link href="/pricing">See plans</Link>{payingFor(user) && <> <Link href={cardOffer(user) ? "/card" : "/pay"}>{user.requested_plan ? `Pay for ${getPlan(user.requested_plan).name}` : !cardOffer(user) ? "Pay for a month" : cardOf(user.id) ? "Your card" : "Add a card"}</Link></>}</p>
          </div>}
        </div>
      </Band>
      <main className="wrap page">
        {uploadsStopped(user, money)}
        {galleries.length === 0 ? (
          <>
            <h2 className="title">Your galleries</h2>
            <div className="empty">
              <div className="prints" aria-hidden><i /><i /><i /></div>
              <h3>Your first gallery will hang here</h3>
              <p className="muted">Name it above, then add the photos and videos from your shoot.</p>
            </div>
          </>
        ) : (
          <GalleryList
            galleries={galleries.map((g) => ({
              id: g.id,
              title: g.title,
              contents: contents(g),
              cover: g.cover,
              spot: spot(g),
              published: !!g.published,
              about: `${g.title} ${g.description} ${g.event_date ? formatDate(g.event_date) : ""}`,
            }))}
          />
        )}
      </main>
    </>
  );
}
