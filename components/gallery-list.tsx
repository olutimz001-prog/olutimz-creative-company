"use client";

import Link from "next/link";
import { useState } from "react";

/** `about` is every word a gallery can be found by. */
export type GalleryCard = { id: string; title: string; contents: string; cover: string | null; spot: string; published: boolean; about: string };

// Ignores capitals and accents, so "ade" finds "Ad\u00e9".
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The photographer's galleries, with a search box once there is more than one. */
export function GalleryList({ galleries }: { galleries: GalleryCard[] }) {
  const [search, setSearch] = useState("");
  const words = plain(search).split(/\s+/).filter(Boolean);
  const found = galleries.filter((g) => {
    const about = plain(g.about);
    return words.every((w) => about.includes(w));
  });
  return (
    <>
      <div className="list-head">
        <h2 className="title">Your galleries</h2>
        {galleries.length > 1 && (
          <label className="field">
            Search your galleries
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Client, event or date" autoComplete="off" />
          </label>
        )}
      </div>
      <p role="status" className="muted found">{words.length > 0 && found.length > 0 && `${found.length} of ${galleries.length} galleries`}</p>
      {found.length === 0 ? (
        <div className="empty">
          <h3>No gallery matches &ldquo;{search.trim()}&rdquo;</h3>
          <p className="muted">Try one word, such as the client&apos;s name or the month of the shoot.</p>
          <button type="button" className="button" onClick={() => setSearch("")}>Show all galleries</button>
        </div>
      ) : (
        <div className="cards">
          {found.map((g) => (
            <Link key={g.id} href={`/dashboard/galleries/${g.id}`} className="card">
              {g.cover && <img src={`/api/files/${g.cover}?v=thumb`} alt="" loading="lazy" style={{ objectPosition: g.spot }} />}
              <span className={g.published ? "chip live" : "chip"}>{g.published ? "Shared" : "Draft"}</span>
              <div><h3>{g.title}</h3><p>{g.contents}</p></div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
