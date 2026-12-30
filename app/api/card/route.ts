import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { finishCard } from "@/lib/cards";

/** Paystack sends people back here. Nothing in the address is trusted: we ask Paystack what really happened. */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const reference = new URL(req.url).searchParams.get("reference") ?? "";
  const outcome = await finishCard(reference, user.id).catch((err) => {
    console.error("Could not check a payment:", err instanceof Error ? err.message : err);
    return "unknown" as const;
  });
  redirect(outcome === "ok" ? "/dashboard" : `/card?problem=${outcome}`);
}