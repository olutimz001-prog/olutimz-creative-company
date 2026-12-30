import Link from "next/link";
import { currentUser } from "@/lib/auth";
import type { Gallery } from "@/lib/db";

/** Tells the photographer what clients can do, since they themselves are never asked for the password. */
export async function OwnerNote({ gallery }: { gallery: Gallery }) {
  const mine = (await currentUser())?.id === gallery.user_id;
  return (
    <aside className="owner-note">
      <p>
        <strong>You&apos;re viewing this as {mine ? "the photographer" : "the company"}.</strong>{" "}
        {!gallery.published ? "Clients can't open it until it's shared." : gallery.password_hash ? "Clients will be asked for the password." : "Anyone with the link can open it, with no password."}
        {!gallery.allow_downloads && " Clients can't download."}
      </p>
      {mine && <Link href={`/dashboard/galleries/${gallery.id}`}>Edit gallery</Link>}
    </aside>
  );
}
