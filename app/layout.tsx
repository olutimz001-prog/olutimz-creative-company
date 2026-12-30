import "@fontsource-variable/schibsted-grotesk";
// Lettering that photographers can choose for a gallery. Browsers fetch each one only where it is used.
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/cormorant/wght-italic.css";
import "@fontsource/anton";
import type { Metadata } from "next";
import { APP_NAME, SHARE_IMAGE } from "@/lib/config";
import "./globals.css";

const ABOUT = "Deliver photos and videos to your clients in a private online gallery.";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: ABOUT,
  metadataBase: new URL(process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")),
  openGraph: { title: APP_NAME, description: ABOUT, images: [SHARE_IMAGE] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
