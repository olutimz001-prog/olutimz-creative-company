"use client";

/** Shown when a page breaks. The details go to the server's log, never to the visitor. */
export default function ErrorPage() {
  return (
    <main className="stage-panel locked">
      <h1>Something went wrong</h1>
      <p>It&apos;s our fault, not yours. Your photos are safe. Try again in a moment.</p>
      <button className="button primary" onClick={() => location.reload()}>Try again</button>
      <p><a href="/">Go to the home page</a></p>
    </main>
  );
}