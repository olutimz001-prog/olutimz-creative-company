import { NextResponse, type NextRequest } from "next/server";

/** Files in the cloud are shown straight from there, so pages must be allowed to load them. */
const storage = () => {
  try {
    return process.env.S3_ENDPOINT ? new URL(process.env.S3_ENDPOINT).origin : "";
  } catch {
    return "";
  }
};

/**
 * Tells the browser what each page may load. Only scripts carrying this page's own random code run,
 * so a script that somebody manages to slip into a page does nothing.
 */
export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === "development";
  const rules = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: ${storage()}`.trim(),
    `media-src 'self' ${storage()}`.trim(),
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self' https://checkout.paystack.com",
    "frame-src 'self'",
    "frame-ancestors 'self'", // the design page shows the gallery inside itself
    ...(process.env.SITE_URL?.startsWith("https://") ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("Content-Security-Policy", rules); // Next.js reads the random code from here
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", rules);
  return res;
}

// Pages only. Uploads go to /api and must not pass through here, because it would hold them in memory.
export const config = { matcher: "/((?!api/|_next/|samples/|.*\\.(?:webp|png|jpg|mp4|ico)$).*)" };