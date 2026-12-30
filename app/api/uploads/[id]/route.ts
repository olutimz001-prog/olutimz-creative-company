import { currentUser, ownedMedia, sameOrigin } from "@/lib/auth";
import { startJobs } from "@/lib/jobs";
import { finishUpload } from "@/lib/media";
import { appendToFile, fileSize } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };
const fail = (status: number, error: string) => Response.json({ error }, { status });
const busy = new Set<string>();

/** How much has arrived, so an interrupted upload can continue from there. */
export async function GET(_: Request, { params }: Ctx) {
  const user = await currentUser();
  const media = user && ownedMedia(user, (await params).id);
  if (!media) return fail(404, "Upload not found.");
  return Response.json({ offset: (await fileSize(media.id, "original")) ?? 0, ready: media.status !== "uploading" });
}

/** Step 2: send the next chunk. The last chunk completes the upload. */
export async function PUT(req: Request, { params }: Ctx) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const user = await currentUser();
  if (!user) return fail(401, "Your session ended. Log in again.");
  const media = ownedMedia(user, (await params).id);
  if (!media || media.status !== "uploading") return fail(404, "Upload not found.");
  if (busy.has(media.id)) return fail(409, "Upload is busy.");
  busy.add(media.id);
  try {
    let size = (await fileSize(media.id, "original")) ?? 0;
    if (Number(new URL(req.url).searchParams.get("offset")) !== size) return fail(409, "Upload is out of step.");
    if (req.body && size < media.size) {
      try {
        size = await appendToFile(media.id, req.body, media.size);
      } catch {
        return fail(400, "The upload was interrupted.");
      }
    }
    if (size < media.size) return Response.json({ offset: size, ready: false });
    if (!(await finishUpload(media))) return fail(422, "This file is damaged or isn't a real photo or video.");
    startJobs();
    return Response.json({ offset: size, ready: true });
  } finally {
    busy.delete(media.id);
  }
}
