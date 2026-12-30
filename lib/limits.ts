import { headers } from "next/headers";

/*
 * Limits on how often something may be tried. Kept in memory, which is fine for one server.
 */
const counts = new Map<string, { count: number; until: number }>();

/** Counts one try. False once `most` tries were made within `minutes`. */
export function allow(key: string, most: number, minutes: number) {
  const now = Date.now();
  let c = counts.get(key);
  if (!c || c.until < now) {
    if (counts.size >= 50_000) for (const [k, old] of counts) if (old.until < now) counts.delete(k);
    // Still full: drop the oldest ones, never everything, so nobody can wipe the counts by flooding them.
    for (const k of counts.keys()) {
      if (counts.size < 50_000) break;
      counts.delete(k);
    }
    c = { count: 0, until: now + minutes * 60_000 };
    counts.set(key, c);
  }
  return ++c.count <= most;
}

/** Takes back one try, for when it turned out to be right. */
export function forgive(key: string) {
  const c = counts.get(key);
  if (c) c.count--;
}

export const clearTries = (key: string) => counts.delete(key);

/**
 * The visitor's internet address, as reported by the web server in front of this app. Only the last
 * entry counts, because a visitor can make up the others. Undefined on this computer itself.
 */
export function addressIn(list: string | null) {
  const last = list?.split(",").at(-1)?.trim().replace(/^::ffff:/, "");
  if (!last || last === "::1" || last.startsWith("127.")) return undefined;
  // One home or phone gets a whole block of the newer, longer addresses.
  return last.includes(":") ? last.split(":").slice(0, 4).join(":") : last;
}

/** Counts one try for this visitor's address. Many phones can share one, so keep `most` generous. */
export async function allowVisitor(what: string, most: number, minutes: number) {
  const address = addressIn((await headers()).get("x-forwarded-for"));
  return !address || allow(`${what}@${address}`, most, minutes);
}

/** For passwords: a few tries from one place, and more from everywhere, so a stranger can't easily lock the real person out. */
export async function passwordTry(key: string) {
  const here = `${key}@${addressIn((await headers()).get("x-forwarded-for")) ?? "local"}`;
  return {
    allowed: allow(here, 15, 15) && allow(key, 150, 15),
    right() {
      forgive(here);
      forgive(key);
    },
    clear() {
      clearTries(here);
      clearTries(key);
    },
  };
}