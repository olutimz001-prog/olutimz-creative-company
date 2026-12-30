import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import nodemailer from "nodemailer";
import { APP_NAME, formatBytes, formatDay } from "./config";
import { sha256 } from "./cookies";
import { naira } from "./currency";
import { all, one, run, type User } from "./db";

/** Email is off until `npm run set-email` has been run. A live site also needs its own address in SITE_URL. */
export const emailReady = () => !!(process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD && (process.env.SITE_URL || process.env.NODE_ENV !== "production"));

/** True while an account may not upload or share, because nobody has shown its email address is real. */
export const mustConfirm = (user: User) => emailReady() && user.role !== "admin" && !user.email_confirmed;

/** The address for links in emails. The visitor's own request is only trusted on this computer or its Wi-Fi. */
export async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const host = await headers().then((h) => h.get("host") ?? "", () => ""); // background work has no visitor
  return /^(localhost|(192\.168|10\.\d{1,3}|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(host) ? `http://${host}` : "http://localhost:3000";
}

// Gmail stops at about 500 a day.
const DAILY = 400;
let sent = { day: "", count: 0 };

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

async function send(to: string, subject: string, lines: string[], button: { label: string; url: string }) {
  const day = new Date().toISOString().slice(0, 10);
  if (sent.day !== day) sent = { day, count: 0 };
  if (sent.count++ >= DAILY) throw new Error("Daily email limit reached");
  const local = process.env.EMAIL_HOST === "127.0.0.1"; // the pretend mail server in tests
  const mail = nodemailer.createTransport({
    ...(local ? { host: "127.0.0.1", port: Number(process.env.EMAIL_PORT), secure: false, ignoreTLS: true } : { host: "smtp.gmail.com", port: 465, secure: true }),
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
  const [first, ...rest] = lines;
  await mail.sendMail({
    from: { name: APP_NAME, address: process.env.EMAIL_USER! },
    to,
    subject,
    text: [first, `${button.label}: ${button.url}`, ...rest, APP_NAME].join("\n\n"),
    html: `<div style="font:16px/1.5 Arial,sans-serif;color:#00203c;max-width:520px"><p>${escape(first)}</p><p style="margin:28px 0"><a href="${escape(button.url)}" style="background:#d92b17;color:#fff;padding:13px 26px;border-radius:99px;text-decoration:none;font-weight:bold">${escape(button.label)}</a></p>${rest.map((l) => `<p>${escape(l)}</p>`).join("")}<p style="color:#4a6378">${escape(APP_NAME)}</p></div>`,
  });
}

const HOUR = 60 * 60 * 1000;
const KINDS = {
  confirm: {
    lasts: 72 * HOUR, path: "/confirm", subject: "Confirm your email", label: "Confirm my email",
    lines: ["Press the button to confirm this email address, so you can upload and share galleries.", "The link works for 3 days. If you didn't create an account, ignore this email."],
  },
  reset: {
    lasts: HOUR, path: "/reset", subject: "Choose a new password", label: "Choose a new password",
    lines: ["Press the button to choose a new password.", "The link works for 1 hour. If you didn't ask for this, ignore this email and your password stays the same."],
  },
};
export type LinkKind = keyof typeof KINDS;

/** Emails a link. Returns false when this account has already been sent several in the last hour. */
export async function sendLink(user: User, kind: LinkKind) {
  const now = Date.now();
  run("DELETE FROM email_links WHERE expires_at < ? AND created_at < ?", now, now - HOUR);
  if (one<{ n: number }>("SELECT COUNT(*) AS n FROM email_links WHERE user_id = ? AND created_at > ?", user.id, now - HOUR)!.n >= 5) return false;
  const { lasts, path, subject, label, lines } = KINDS[kind];
  const token = randomBytes(32).toString("base64url");
  run("INSERT INTO email_links (token_hash, user_id, kind, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)", sha256(token), user.id, kind, user.email, now, now + lasts);
  await send(user.email, subject, lines, { label, url: `${await siteUrl()}${path}?token=${token}` });
  return true;
}

const VALID = "token_hash = ? AND kind = ? AND expires_at > ? AND email = (SELECT email FROM users WHERE id = user_id)";
export const linkWorks = (token: string, kind: LinkKind) => !!one(`SELECT 1 FROM email_links WHERE ${VALID}`, sha256(token), kind, Date.now());

/** Uses up a link, and says whose it was. */
export const useLink = (token: string, kind: LinkKind) =>
  one<{ user_id: string }>(`UPDATE email_links SET expires_at = 0 WHERE ${VALID} RETURNING user_id`, sha256(token), kind, Date.now())?.user_id;

/** Tells every owner that a photographer sent proof of payment. */
export async function alertOwners(name: string, amount: string, plan: string) {
  if (!emailReady()) return;
  const url = `${await siteUrl()}/admin`;
  const owners = all<{ email: string }>("SELECT email FROM users WHERE role = 'admin' AND status = 'active'");
  const results = await Promise.allSettled(owners.map((o) =>
    send(o.email, `Payment to check: ${amount} from ${name}`, [`${name} says they paid ${amount} for the ${plan} plan, and sent a picture of the transfer.`, "Look for the money in your bank account before you confirm it. A picture alone doesn't prove it arrived."], { label: "Open the Admin page", url }),
  ));
  for (const r of results) if (r.status === "rejected") emailFailed(r.reason);
}

/** Sent a few days before a card is charged, so nobody is surprised. */
export async function cardReminder(user: User, last4: string, price: number, when: number) {
  if (!emailReady()) return;
  await send(user.email, `We will charge your card ${naira(price)} on ${formatDay(when)}`, [
    `Your plan at ${APP_NAME} renews on ${formatDay(when)}. We will charge ${naira(price)} to your card ending in ${last4}.`,
    "To keep your plan, you don\u0027t need to do anything. If you don\u0027t want to pay, cancel before that day.",
  ], { label: "See or cancel my plan", url: `${await siteUrl()}/card` });
}

export async function cardFailed(user: User, last4: string, price: number, next?: number) {
  if (!emailReady()) return;
  await send(user.email, "Your card payment didn\u0027t go through", [
    `We couldn\u0027t charge ${naira(price)} to your card ending in ${last4}. ${next ? `We will try again on ${formatDay(next)}.` : "We won\u0027t try this card again."}`,
    "You can\u0027t upload anything new until you pay. Your photos are safe, and your clients\u0027 links still work.",
  ], { label: "Use another card", url: `${await siteUrl()}/card` });
}

/** Files over someone's space will be deleted on a day. Nothing is deleted unless these were sent. */
export async function filesWarning(user: User, over: number, space: number, until: number) {
  await send(user.email, `Your files will be deleted on ${formatDay(until)}`, [
    `You have ${formatBytes(over)} more than the ${formatBytes(space)} you can keep on your account at ${APP_NAME}. On ${formatDay(until)} we will delete the oldest photos and videos that don't fit. We can't get them back after that.`,
    "To keep everything, pay for a plan with enough space before that day. You can also download what you need and delete some files yourself.",
    "Your clients should download their photos before that day too.",
  ], { label: "Keep my files", url: `${await siteUrl()}/pricing` });
}

export async function filesDeleted(user: User, count: number) {
  await send(user.email, "We deleted files that didn't fit your account", [
    `We deleted ${count} of your oldest photos and videos, because they didn't fit in your space and the time to pay had passed. Your newest files are still there.`,
  ], { label: "See my galleries", url: `${await siteUrl()}/dashboard` });
}

export const emailFailed = (err: unknown) => console.error("Email not sent:", err instanceof Error ? err.message : "unknown error");
