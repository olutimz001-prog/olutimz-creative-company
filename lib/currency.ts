import { cookies, headers } from "next/headers";
import { one } from "./db";

export type Currency = "NGN" | "USD";
export const CURRENCY_COOKIE = "currency";
export const RATE_SETTING = "naira_per_dollar";

/** How many naira one dollar is worth. The owners keep it up to date on the admin page. */
export const exchangeRate = () => Number(one<{ value: string }>("SELECT value FROM settings WHERE key = ?", RATE_SETTING)?.value ?? 1397);

export const naira = (price: number) => `₦${price.toLocaleString("en-NG")}`;
/** Whole dollars, and never less than one. */
export const dollars = (price: number) => `$${Math.max(1, Math.round(price / exchangeRate())).toLocaleString("en-US")}`;
/** For the owners, who may be paid in either. */
export const bothPrices = (price: number) => `${naira(price)} or ${dollars(price)}`;

/** Naira for visitors in Nigeria and dollars for everyone else, unless they picked one themselves. */
export async function getCurrency(): Promise<{ currency: Currency; money: (price: number) => string }> {
  const chosen = (await cookies()).get(CURRENCY_COOKIE)?.value;
  const h = await headers();
  // Cloudflare adds the visitor's country. Without it, go by the language set on their device.
  const country = h.get("cf-ipcountry");
  const nigeria = country ? country === "NG" : /-NG\b/i.test(h.get("accept-language") ?? "");
  const currency = chosen === "NGN" || chosen === "USD" ? chosen : nigeria ? "NGN" : "USD";
  return { currency, money: currency === "NGN" ? naira : dollars };
}
