import type { NextConfig } from "next";

const config: NextConfig = {
  // Lets other devices on the same Wi-Fi try the site while it runs with "npm run dev".
  // These are the address ranges that Wi-Fi networks give out.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*.*`)],
  poweredByHeader: false,
  // For every answer, files included. The rules for scripts and pictures are in proxy.ts.
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" }, // browsers ignore this without https
      ],
    }];
  },
  // These find their program files relative to their own folder, so they can't be bundled.
  serverExternalPackages: ["ffmpeg-static", "onnxruntime-web"],
};

export default config;
