import { GB } from "./config";
import type { User } from "./db";

/*
 * The plans photographers can buy. Prices are in naira per month; lib/currency.ts turns them into dollars.
 * Changing storage here affects plans assigned from now on, not existing accounts.
 */
export const PLANS = [
  { id: "free", name: "Free trial", price: 0, storage: 3 * GB, videoMinutes: 10, maxVideo: 1920 },
  { id: "starter", name: "Starter", price: 7_000, storage: 10 * GB, videoMinutes: 30, maxVideo: 1920 },
  { id: "standard", name: "Standard", price: 15_000, storage: 100 * GB, videoMinutes: 60, maxVideo: 1920 },
  { id: "premium", name: "Premium", price: 25_000, storage: 500 * GB, videoMinutes: 120, maxVideo: 3840 },
  { id: "elite", name: "Elite", price: 40_000, storage: 1000 * GB, videoMinutes: 300, maxVideo: 3840 },
];

export const isPlan = (id: string) => PLANS.some((p) => p.id === id);
export const isPaidPlan = (id: string) => PLANS.some((p) => p.id === id && p.price > 0);
export const getPlan = (id: string) => PLANS.find((p) => p.id === id) ?? PLANS[0];
/** What an account may use. The company's own admin account is free and has no limits. */
export function limitsOf(user: User) {
  const { videoMinutes, maxVideo } = getPlan(user.plan);
  if (user.role === "admin") return { storage: Infinity, videoMinutes: Infinity, maxVideo: 3840 };
  return { storage: user.storage_limit, videoMinutes, maxVideo };
}
export const videoTime = (minutes: number) =>
  minutes < 60 ? `${minutes} minutes` : minutes === 60 ? "1 hour" : `${minutes / 60} hours`;

/** The same day next month, or that month's last day when it is shorter. */
export function addMonth(from: number) {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + 1);
  if (d.getUTCDate() !== day) d.setUTCDate(0);
  return d.getTime();
}
/** The month has ended without payment: no new uploads, but everything already there keeps working. */
export const isOverdue = (user: User) => user.role !== "admin" && user.plan_until !== null && user.plan_until <= Date.now();

const DAY = 24 * 60 * 60 * 1000;
/** Whole days already paid for and not used yet. */
export const paidDaysLeft = (user: User) =>
  isPaidPlan(user.plan) && user.free_month !== 1 && user.plan_until ? Math.max(0, Math.round((user.plan_until - Date.now()) / DAY)) : 0;
/** What those days are worth on another plan, in days: half a month of Starter buys fewer days of Elite. */
export const carriedDays = (user: User, id: string) =>
  user.plan === id || !isPaidPlan(id) ? 0 : Math.ceil((paidDaysLeft(user) * getPlan(user.plan).price) / getPlan(id).price);
/** When the first month of a newly chosen plan ends, with the carried days added. */
export const firstMonthEnds = (user: User, id: string) => addMonth(Date.now()) + carriedDays(user, id) * DAY;
