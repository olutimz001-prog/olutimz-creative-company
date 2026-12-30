"use client";

import "./globals.css";
import ErrorPage from "./error";

/** The same page, for the rare case where even the frame around the site breaks. */
export default function GlobalError() {
  return (
    <html lang="en">
      <body><ErrorPage /></body>
    </html>
  );
}