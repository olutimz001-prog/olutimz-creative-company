import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { galleryAccess } from "./auth";
import { SHARE_IMAGE } from "./config";
import { all, one, type Gallery, type Media } from "./db";

const find = (slug: string) => one<Gallery & { studio: string }>("SELECT g.*, u.name AS studio FROM galleries g JOIN users u ON u.id = g.user_id WHERE g.slug = ?", slug);

/** The gallery behind a client's link. Shows "not available" if this visitor may not know about it. */
export async function openGallery(slug: string) {
  const gallery = find(slug);
  const access = gallery ? await galleryAccess(gallery) : "none";
  if (!gallery || access === "none") notFound();
  return { gallery, access, canDownload: access === "owner" || !!gallery.allow_downloads };
}

export async function galleryMetadata(slug: string): Promise<Metadata> {
  const gallery = find(slug);
  const visible = gallery && (await galleryAccess(gallery)) !== "none";
  const robots = { index: false, follow: false };
  if (!visible) return { title: "Gallery", robots };
  // Shown in WhatsApp and other apps. Locked galleries keep the site's own picture.
  const cover = gallery.published && !gallery.password_hash && !gallery.ask_email ? coverOf(gallery) : undefined;
  const about = `Photos by ${gallery.studio}`;
  return {
    title: gallery.title,
    description: about,
    robots,
    openGraph: { title: gallery.title, description: about, images: [cover ? { url: `/api/g/${gallery.slug}/cover?v=${cover.id}`, width: 1200, height: 630 } : SHARE_IMAGE] },
  };
}

export const readyMedia = (galleryId: string) =>
  all<Media>("SELECT * FROM media WHERE gallery_id = ? AND status = 'ready' ORDER BY created_at, id", galleryId);
export const hasImage = (m: Media) => m.kind === "photo" || !!m.has_poster;
export const coverOf = (gallery: Gallery) => {
  const media = readyMedia(gallery.id).filter(hasImage);
  return media.find((m) => m.id === gallery.cover_media_id) ?? media[0];
};
export const ratioOf = (m: Media) => (m.width && m.height ? m.width / m.height : 16 / 9);
