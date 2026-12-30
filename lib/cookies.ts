import { createHash } from "node:crypto";

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
