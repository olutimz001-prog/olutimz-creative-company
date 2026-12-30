import { readFile } from "node:fs/promises";
import { currentUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { proofPath, type Payment } from "@/lib/payments";

/** The picture of a transfer. Only the owners and the person who sent it can open it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const notFound = () => new Response("Not found", { status: 404 });
  const user = await currentUser();
  const payment = user && one<Payment>("SELECT * FROM payments WHERE id = ?", (await params).id);
  if (!payment || (user.role !== "admin" && payment.user_id !== user.id)) return notFound();
  const image = await readFile(proofPath(payment.id)).catch(() => undefined);
  if (!image) return notFound();
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
