"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function PaymentProof() {
  const router = useRouter();
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    if (!file) return setError("Choose a picture of your payment first.");
    setBusy(true);
    setError("");
    const body = new FormData();
    body.set("proof", file);
    try {
      const res = await fetch("/api/payments", { method: "POST", body });
      if (res.ok) return router.refresh();
      setError((await res.json().catch(() => ({}))).error ?? "That didn't go through. Try again.");
    } catch {
      setError("Connection problem. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <label className="field">
        Screenshot or photo of your payment
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { setFile(e.target.files?.[0]); setError(""); }} />
      </label>
      <button className="button primary" onClick={send} disabled={busy}>{busy ? "Sending…" : "I've paid, send this"}</button>
      <p role="status" className="small error">{error}</p>
    </div>
  );
}

export function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="link-button" onClick={() => {
      // Browsers only allow copying on https or localhost, so show the text everywhere else.
      if (!navigator.clipboard) prompt("Copy this:", text);
      else navigator.clipboard.writeText(text).then(() => setCopied(true), () => prompt("Copy this:", text));
    }}>
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
