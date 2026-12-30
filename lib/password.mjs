import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password.normalize("NFKC"), salt, 64);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  const [salt, key] = stored.split(":").map((p) => Buffer.from(p, "hex"));
  const candidate = await derive(password.normalize("NFKC"), salt, 64);
  return timingSafeEqual(key, candidate);
}
