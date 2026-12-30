import path from "node:path";
import { one, type User } from "./db";
import { DATA_DIR } from "./paths";
import { isPaidPlan } from "./plans";

/** A photographer's picture of a bank transfer, for the owners to check against their account. */
export type Payment = {
  id: string;
  user_id: string;
  plan: string;
  amount: string;
  status: "waiting" | "confirmed" | "rejected";
  created_at: number;
};

export const PROOF_DIR = path.join(DATA_DIR, "proofs");
export const proofPath = (id: string) => path.join(PROOF_DIR, `${id}.webp`);

/** The plan the next payment is for: the one asked for, or another month of the current one. */
export const payingFor = (user: User) => user.requested_plan ?? (isPaidPlan(user.plan) ? user.plan : undefined);
export const lastPayment = (userId: string) => one<Payment>("SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1", userId);

export const BANK_FIELDS = ["bank_name", "account_name", "account_number", "dollar_details"] as const;
type Bank = Record<(typeof BANK_FIELDS)[number], string>;
export function bankDetails() {
  const value = (key: string) => one<{ value: string }>("SELECT value FROM settings WHERE key = ?", key)?.value ?? "";
  return Object.fromEntries(BANK_FIELDS.map((k) => [k, value(k)])) as Bank;
}
