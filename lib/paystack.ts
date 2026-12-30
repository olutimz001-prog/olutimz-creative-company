/*
 * Card payments through Paystack. Card numbers are typed on Paystack's own page and never reach this server.
 */

const KEY = process.env.PAYSTACK_SECRET_KEY ?? "";
const pretend = process.env.PAYSTACK_URL?.startsWith("http://127.0.0.1:") ? process.env.PAYSTACK_URL : undefined; // in tests
const API = pretend ?? "https://api.paystack.co";
const isTestKey = KEY.startsWith("sk_test_");

/** Off without a key. A site that is online also needs the live key, or anyone could "pay" with a test card. */
export const cardsReady = () => /^sk_(test|live)_/.test(KEY) && !(isTestKey && !!process.env.SITE_URL && !pretend);
export const cardsAreTest = () => cardsReady() && isTestKey;

export type Transaction = {
  status: string;
  amount: number;
  currency: string;
  paused?: boolean; // the bank wants the person to approve it
  authorization?: { authorization_code?: string; reusable?: boolean; brand?: string; last4?: string; exp_month?: string; exp_year?: string };
};

/** Paystack understood the request and said no. Any other error means we don't know what happened. */
export class Refused extends Error {}

async function call<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(API + path, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  const answer = (await res.json().catch(() => undefined)) as { status?: boolean; message?: string; data?: T } | undefined;
  if (res.ok && answer?.status && answer.data) return answer.data;
  const message = `Paystack ${res.status}: ${answer?.message ?? "no message"}`;
  throw [400, 404, 422].includes(res.status) ? new Refused(message) : new Error(message);
}

/** The address of Paystack's page for typing a card. */
export async function openCheckout(input: { reference: string; email: string; amount: number; callback_url: string }) {
  const { authorization_url } = await call<{ authorization_url: string }>("/transaction/initialize", { ...input, currency: "NGN", channels: ["card"] });
  if (!authorization_url.startsWith(pretend ?? "https://checkout.paystack.com/")) throw new Error("Unexpected payment page address");
  return authorization_url;
}

export const findTransaction = (reference: string) => call<Transaction>(`/transaction/verify/${encodeURIComponent(reference)}`);
export const chargeCard = (input: { reference: string; email: string; amount: number; authorization_code: string }) =>
  call<Transaction>("/transaction/charge_authorization", { ...input, currency: "NGN" });
export const giveBack = (reference: string) => call<object>("/refund", { transaction: reference });