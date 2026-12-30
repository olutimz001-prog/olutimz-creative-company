"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import {
  endSession,
  galleryNeeds,
  grantGalleryAccess,
  ownedGallery,
  ownedMedia,
  requireAdmin,
  requireUser,
  startSession,
} from "./auth";
import { deleteAccount } from "./accounts";
import { suggestFrom, type Suggestion } from "./auto-design";
import { addPaidMonth, switchPlan } from "./billing";
import { beginCard, removeCard } from "./cards";
import { GB } from "./config";
import { CONTACT } from "./contact";
import { CURRENCY_COOKIE, RATE_SETTING, type Currency } from "./currency";
import { all, newId, one, run, type Gallery, type User } from "./db";
import { deleteMedia } from "./media";
import { emailFailed, emailReady, linkWorks, mustConfirm, sendLink, useLink } from "./email";
import { cleanDesign, cleanFocus, PARTS } from "./design";
import { BANK_FIELDS, type Payment } from "./payments";
import { hashPassword, verifyPassword } from "./password.mjs";
import { allow, allowVisitor, passwordTry } from "./limits";
import { readSmallFile } from "./storage";
import { rememberVisitor } from "./visitors";
import { cardsReady } from "./paystack";
import { getPlan, isPaidPlan, isPlan } from "./plans";

export type FormState = { error?: string; ok?: string } | undefined;

const TOO_MANY = { error: "Too many attempts. Wait 15 minutes, then try again." };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (form: FormData, name: string, max = 200) => String(form.get(name) ?? "").trim().slice(0, max);
// Passwords are not trimmed or shortened; very long ones are rejected instead.
const secret = (form: FormData) => String(form.get("password") ?? "");

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name", 80);
  const email = text(form, "email").toLowerCase();
  const password = secret(form);
  if (!name) return { error: "Enter your name or studio name." };
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 8 || password.length > 200) return { error: "Use a password of at least 8 characters." };
  if (!(await allowVisitor("signup", 20, 60))) return { error: "Too many accounts were made from your connection. Try again in an hour." };
  // A plan is only a request until it is paid for: the account starts on the free trial.
  const plan = text(form, "plan");
  const requested = isPaidPlan(plan) ? plan : null;
  const id = newId();
  const added = run(
    "INSERT OR IGNORE INTO users (id, name, email, password_hash, storage_limit, requested_plan, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id, name, email, await hashPassword(password), getPlan("free").storage, requested, Date.now(),
  );
  if (!added.changes) return { error: "That email already has an account. Log in instead." };
  if (emailReady()) after(() => sendLink(one<User>("SELECT * FROM users WHERE id = ?", id)!, "confirm").catch(emailFailed));
  await startSession(id);
  redirect(requested && cardsReady() ? "/card" : requested ? "/pricing" : "/dashboard");
}

export async function logIn(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email").toLowerCase();
  const password = secret(form);
  const tries = await passwordTry(`login:${email}`);
  if (!tries.allowed || !(await allowVisitor("login", 100, 15))) return TOO_MANY;
  const user = one<User>("SELECT * FROM users WHERE email = ?", email);
  if (!user || password.length > 200 || !(await verifyPassword(password, user.password_hash))) {
    return { error: "That email and password don't match." };
  }
  if (user.status !== "active") return { error: "This account is suspended. Contact support." };
  tries.clear();
  await startSession(user.id);
  redirect(user.role === "admin" ? "/admin" : "/dashboard");
}

const NOT_SENT = { error: "We couldn't send the email. Try again in a few minutes." };
const ENOUGH = { error: "We've sent several emails already. Check your spam folder, or try again in an hour." };

/** Sends the confirmation again, to a corrected address if one was typed. */
export async function resendConfirmation(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  if (!mustConfirm(user)) redirect("/dashboard");
  const email = text(form, "email").toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  if (!(await allowVisitor("email", 20, 60))) return ENOUGH;
  if (email !== user.email && !run("UPDATE OR IGNORE users SET email = ? WHERE id = ? AND email_confirmed = 0", email, user.id).changes) return { error: "That email already has an account." };
  revalidatePath("/confirm");
  try {
    return (await sendLink({ ...user, email }, "confirm")) ? { ok: `Sent to ${email}. Check your inbox and your spam folder.` } : ENOUGH;
  } catch (err) {
    emailFailed(err);
    return NOT_SENT;
  }
}

/** Pressed by a person, because some mail programs open every link by themselves. */
export async function confirmEmail(token: string) {
  const id = useLink(token, "confirm");
  if (!id) redirect("/confirm?token=used");
  run("UPDATE users SET email_confirmed = 1 WHERE id = ?", id);
  redirect("/confirm?done=1");
}

/** Gives the same answer whether or not the account exists, so it can't be used to look people up. */
export async function forgotPassword(_: FormState, form: FormData): Promise<FormState> {
  if (!emailReady()) return NOT_SENT;
  const email = text(form, "email").toLowerCase();
  if (!EMAIL.test(email)) return { error: "Enter a valid email address." };
  if (!(await allowVisitor("email", 20, 60))) return ENOUGH;
  after(async () => {
    const user = one<User>("SELECT * FROM users WHERE email = ? AND status = 'active'", email);
    if (user) await sendLink(user, "reset").catch(emailFailed);
  });
  return { ok: "If that email has an account, a link is on its way. Check your inbox and your spam folder." };
}

export async function resetPassword(token: string, _: FormState, form: FormData): Promise<FormState> {
  const password = secret(form);
  if (password.length < 8 || password.length > 200) return { error: "Use a password of at least 8 characters." };
  const expired = { error: "This link has expired or was already used. Ask for a new one." };
  if (!linkWorks(token, "reset")) return expired; // before the slow part, so made-up links cost nothing
  const hash = await hashPassword(password);
  const id = useLink(token, "reset");
  if (!id) return expired;
  // Opening the link also shows that the address is real. Every device has to log in again.
  run("UPDATE users SET password_hash = ?, email_confirmed = 1 WHERE id = ?", hash, id);
  run("DELETE FROM sessions WHERE user_id = ?", id);
  (await passwordTry(`login:${one<User>("SELECT * FROM users WHERE id = ?", id)!.email}`)).clear();
  redirect("/login?changed=1");
}

export async function setCurrency(currency: Currency) {
  if (currency !== "NGN" && currency !== "USD") return;
  (await cookies()).set(CURRENCY_COOKIE, currency, { maxAge: 365 * 86400, sameSite: "lax", httpOnly: true, path: "/" });
  revalidatePath("/", "layout");
}

export async function logOut() {
  await endSession();
  redirect("/");
}

function slugify(title: string) {
  const base = title.normalize("NFKD").toLowerCase().replace(/['\u2019\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
  return `${base || "gallery"}-${newId(5)}`; // the random part makes links unguessable
}

export async function createGallery(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const title = text(form, "title", 100);
  if (!title) return { error: "Give the gallery a title." };
  const id = newId();
  run("INSERT INTO galleries (id, user_id, slug, title, created_at) VALUES (?, ?, ?, ?, ?)", id, user.id, slugify(title), title, Date.now());
  redirect(`/dashboard/galleries/${id}`);
}

export async function updateGallery(galleryId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const gallery = ownedGallery(user, galleryId);
  if (!gallery) return { error: "Gallery not found." };
  const title = text(form, "title", 100);
  if (!title) return { error: "Give the gallery a title." };
  const date = text(form, "event_date");
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))) return { error: "Enter a valid date." };

  const ticked = (name: string) => (form.get(name) === "on" ? 1 : 0);
  let passwordHash = gallery.password_hash;
  const password = secret(form);
  if (form.get("protected") !== "on") passwordHash = null;
  else if (password) {
    if (password.length < 4 || password.length > 200) return { error: "Use a gallery password of at least 4 characters." };
    passwordHash = await hashPassword(password);
  } else if (!passwordHash) return { error: "Enter a password for this gallery." };

  run(
    "UPDATE galleries SET title = ?, description = ?, event_date = ?, password_hash = ?, allow_downloads = ?, allow_favorites = ?, ask_email = ? WHERE id = ?",
    title, text(form, "description", 1000), date || null, passwordHash, ticked("allow_downloads"), ticked("allow_favorites"), ticked("ask_email"), gallery.id,
  );
  revalidatePath("/dashboard/galleries/[id]", "layout");
  return { ok: "Settings saved." };
}

export async function updateDesign(galleryId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const gallery = ownedGallery(user, galleryId);
  if (!gallery) return { error: "Gallery not found." };
  const design = cleanDesign(Object.fromEntries(PARTS.map((part) => [part, form.get(part)])));
  const focus = { media: text(form, "cover"), ...cleanFocus({ x: form.get("x"), y: form.get("y"), zoom: form.get("zoom") }) };
  run(
    // A cover must be a picture from this same gallery; anything else keeps the current one.
    `UPDATE galleries SET design = ?, cover_media_id = COALESCE(
       (SELECT id FROM media WHERE id = ? AND gallery_id = galleries.id AND status = 'ready' AND (kind = 'photo' OR has_poster)), cover_media_id)
     WHERE id = ?`,
    JSON.stringify({ ...design, focus }), text(form, "cover"), gallery.id,
  );
  revalidatePath("/dashboard/galleries/[id]", "layout");
  return { ok: "Saved. Clients see this design now." };
}

/** For the "Auto" button. It only suggests: nothing changes for clients until the design is saved. */
export async function suggestDesign(mediaId: string): Promise<Suggestion | { error: string }> {
  const user = await requireUser();
  const media = typeof mediaId === "string" ? ownedMedia(user, mediaId) : undefined;
  if (!media || media.status !== "ready" || (media.kind === "video" && !media.has_poster)) return { error: "Choose a cover photo first." };
  if (!allow(`auto:${user.id}`, 100, 60)) return { error: "You've used Auto a lot in the last hour. Try again later, or choose the design yourself." };
  try {
    return await suggestFrom(await readSmallFile(media.id, "thumb"), media.width || 1600, media.width && media.height ? media.width / media.height : 16 / 9);
  } catch (err) {
    console.error(`Auto design for ${media.id} failed:`, err);
    return { error: "Auto couldn't read this photo. Try again, or choose the design yourself." };
  }
}

export async function setPublished(galleryId: string, published: boolean) {
  const user = await requireUser();
  if (!ownedGallery(user, galleryId)) return;
  if (published && mustConfirm(user)) redirect("/confirm");
  run("UPDATE galleries SET published = ? WHERE id = ?", published ? 1 : 0, galleryId);
  revalidatePath("/dashboard/galleries/[id]", "layout");
}

export async function setCover(mediaId: string) {
  const user = await requireUser();
  const media = ownedMedia(user, mediaId);
  if (!media) return;
  run("UPDATE galleries SET cover_media_id = ? WHERE id = ?", media.id, media.gallery_id);
  revalidatePath("/dashboard/galleries/[id]", "layout");
}

export async function removeMedia(mediaId: string) {
  const user = await requireUser();
  const media = ownedMedia(user, mediaId);
  if (!media) return;
  await deleteMedia(media.id);
  revalidatePath("/dashboard/galleries/[id]", "layout");
}

export async function removeGallery(galleryId: string) {
  const user = await requireUser();
  const gallery = ownedGallery(user, galleryId);
  if (!gallery) return;
  for (const { id } of all<{ id: string }>("SELECT id FROM media WHERE gallery_id = ?", gallery.id)) await deleteMedia(id);
  run("DELETE FROM galleries WHERE id = ?", gallery.id);
  redirect("/dashboard");
}

export async function unlockGallery(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const gallery = one<Gallery>("SELECT * FROM galleries WHERE slug = ? AND published = 1", slug);
  if (!gallery) return { error: "This gallery isn't available." };
  const needs = await galleryNeeds(gallery);
  const email = text(form, "email").toLowerCase();
  if (needs.email && !EMAIL.test(email)) return { error: "Enter your email address." };
  if (needs.password) {
    const password = secret(form);
    const tries = await passwordTry(`gallery:${gallery.id}`);
    if (!tries.allowed) return TOO_MANY;
    if (!gallery.password_hash || password.length > 200 || !(await verifyPassword(password, gallery.password_hash))) {
      return { error: "That password isn't right. Check it with your photographer." };
    }
    tries.right();
    await grantGalleryAccess(gallery);
  }
  if (needs.email && !(await rememberVisitor(gallery, { email }))) return { error: "This gallery has had too many visitors. Tell your photographer." };
  redirect(`/g/${gallery.slug}`);
}

export async function setUserStatus(userId: string, status: "active" | "suspended") {
  await requireAdmin();
  if (status !== "active" && status !== "suspended") return;
  run("UPDATE users SET status = ? WHERE id = ? AND role = 'photographer'", status, userId);
  if (status === "suspended") run("DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE id = ? AND status = 'suspended')", userId);
  revalidatePath("/admin");
}

export async function requestPlan(planId: string) {
  const user = await requireUser();
  if (!isPaidPlan(planId) || planId === user.plan) return;
  run("UPDATE users SET requested_plan = ? WHERE id = ?", planId, user.id);
  if (cardsReady() && user.role !== "admin") redirect("/card");
  revalidatePath("/pricing");
}

/** Sends the person to Paystack's page, where they type their card. */
export async function addCard(): Promise<FormState> {
  const user = await requireUser();
  let url: string | undefined;
  try {
    url = await beginCard(user);
  } catch (err) {
    console.error("Could not open the card page:", err instanceof Error ? err.message : err);
    return { error: "We couldn't open the payment page. Try again in a few minutes. You haven't been charged." };
  }
  if (!url) return { error: "You've tried several times already. Wait an hour, then try again." };
  redirect(url);
}

/** The plan stays until its month ends, and then uploads stop. */
export async function forgetCard() {
  const user = await requireUser();
  removeCard(user.id);
  revalidatePath("/", "layout");
}

export async function withdrawRequest() {
  const user = await requireUser();
  run("UPDATE users SET requested_plan = NULL WHERE id = ?", user.id);
  redirect("/pricing");
}

/** Back to the free trial. Nothing is deleted; uploads wait until the files fit the smaller limit. */
export async function cancelPlan() {
  const user = await requireUser();
  run(
    "UPDATE users SET plan = 'free', storage_limit = ?, plan_until = NULL, free_month = CASE WHEN free_month = 1 THEN 2 ELSE free_month END, requested_plan = NULL WHERE id = ? AND plan <> 'free'",
    getPlan("free").storage, user.id,
  );
  removeCard(user.id);
  revalidatePath("/", "layout");
}

/** The company was paid without proof being sent through the site. */
export async function recordPayment(userId: string) {
  await requireAdmin();
  addPaidMonth(userId);
  revalidatePath("/admin");
}

/** The owner's answer to a photographer's proof. Pressing twice counts once. */
export async function answerPayment(paymentId: string, received: boolean) {
  await requireAdmin();
  const answered = run("UPDATE payments SET status = ? WHERE id = ? AND status = 'waiting'", received ? "confirmed" : "rejected", paymentId);
  if (answered.changes && received) {
    const payment = one<Payment>("SELECT * FROM payments WHERE id = ?", paymentId)!;
    const user = one<User>("SELECT * FROM users WHERE id = ?", payment.user_id)!;
    if (user.plan === payment.plan) addPaidMonth(user.id);
    else switchPlan(user.id, payment.plan);
  }
  revalidatePath("/admin");
}

export async function setBankDetails(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const values = Object.fromEntries(BANK_FIELDS.map((k) => [k, text(form, k, 1000)]));
  values.account_number = values.account_number.replace(/[\s-]/g, "");
  if (!/^\d{10}$/.test(values.account_number)) return { error: "Enter the 10-digit account number." };
  if (!values.bank_name || !values.account_name) return { error: "Enter the bank and the account name." };
  for (const k of BANK_FIELDS) run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", k, values[k]);
  revalidatePath("/", "layout");
  return { ok: "Saved. Photographers see this now." };
}

/** Typing the whole email makes it hard to delete the wrong person. */
export async function removeAccount(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const email = text(form, "delete_email").toLowerCase();
  const user = one<User>("SELECT * FROM users WHERE email = ?", email);
  if (!user) return { error: "No account has that email." };
  if (user.role === "admin") return { error: "That is an owner account. It can't be deleted here." };
  if (form.get("sure") !== "on") return { error: "Tick the box to show you are sure." };
  const problem = await deleteAccount(user);
  revalidatePath("/admin");
  return problem ? { error: problem } : { ok: `${user.name} (${email}) has been deleted.` };
}

/** The address shown at the bottom of the site. Leaving it empty removes it. */
export async function setContactEmail(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const email = text(form, "contact").toLowerCase();
  if (email && !EMAIL.test(email)) return { error: "Enter a valid email address." };
  run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", CONTACT, email);
  revalidatePath("/", "layout");
  return { ok: email ? "Saved. Everyone can see it now." : "Removed from the site." };
}

/** Choosing a paid plan here means its first month is paid. */
export async function setPlan(userId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = String(form.get("plan"));
  if (!isPlan(id)) return { error: "Choose a plan." };
  // Proof waiting for this same plan is answered by this too, so it can't add a second month.
  if (one<User>("SELECT * FROM users WHERE id = ?", userId)?.plan !== id) run("UPDATE payments SET status = 'confirmed' WHERE user_id = ? AND plan = ? AND status = 'waiting'", userId, id);
  switchPlan(userId, id);
  revalidatePath("/admin");
  return { ok: "Saved" };
}

/** Changes every dollar price at once. Naira prices stay as they are. */
export async function setExchangeRate(_: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const rate = Number(form.get("rate"));
  if (!Number.isFinite(rate) || rate < 100 || rate > 100_000) return { error: "Enter how many naira one dollar is worth, such as 1397." };
  run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", RATE_SETTING, String(rate));
  revalidatePath("/", "layout");
  return { ok: "Dollar prices updated." };
}

export async function setStorageLimit(userId: string, _: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const gb = Number(form.get("gb"));
  if (!Number.isFinite(gb) || gb < 0 || gb > 100_000) return { error: "Enter a number of GB." };
  run("UPDATE users SET storage_limit = ? WHERE id = ?", Math.round(gb * GB), userId);
  revalidatePath("/admin");
  return { ok: "Saved" };
}
