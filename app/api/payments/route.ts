import { mkdir, rm } from "node:fs/promises";
import { after } from "next/server";
import sharp from "sharp";
import { currentUser, sameOrigin } from "@/lib/auth";
import { alertOwners } from "@/lib/email";
import { getCurrency } from "@/lib/currency";
import { newId, run } from "@/lib/db";
import { lastPayment, payingFor, PROOF_DIR, proofPath } from "@/lib/payments";
import { getPlan } from "@/lib/plans";

const MAX = 10 * 1024 * 1024;
const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Receives the picture of a transfer. It is redrawn as a fresh image, so nothing else in the file is kept. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Request blocked.");
  const user = await currentUser();
  if (!user || user.role === "admin") return fail(401, "Your session ended. Log in again.");
  const plan = payingFor(user);
  if (!plan) return fail(400, "Choose a plan first.");
  if (lastPayment(user.id)?.status === "waiting") return fail(409, "We already have your last payment and are checking it.");
  const length = Number(req.headers.get("content-length"));
  if (!length) return fail(411, "Choose a picture of your payment.");
  if (length > MAX) return fail(413, "That picture is too big. Use one under 10 MB.");
  const file = (await req.formData().catch(() => undefined))?.get("proof");
  if (!(file instanceof File) || !file.size) return fail(400, "Choose a picture of your payment.");

  const id = newId();
  await mkdir(PROOF_DIR, { recursive: true });
  try {
    await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toFile(proofPath(id));
  } catch {
    await rm(proofPath(id), { force: true });
    return fail(415, "We couldn't open that picture. Use a JPG or PNG screenshot.");
  }
  const amount = (await getCurrency()).money(getPlan(plan).price);
  // The database allows one waiting payment per person, even if two arrive together.
  const added = run("INSERT OR IGNORE INTO payments (id, user_id, plan, amount, created_at) VALUES (?, ?, ?, ?, ?)", id, user.id, plan, amount, Date.now());
  if (!added.changes) {
    await rm(proofPath(id), { force: true });
    return fail(409, "We already have your last payment and are checking it.");
  }
  after(() => alertOwners(user.name, amount, getPlan(plan).name));
  return Response.json({ ok: true });
}
