import { connection } from "next/server";

export default async function NotFound() {
  await connection(); // made fresh each time, so its scripts carry the random code from proxy.ts
  return (
    <main className="stage-panel locked">
      <h1>This page isn&apos;t available</h1>
      <p>The link may be mistyped, or the gallery may no longer be shared. Check with your photographer.</p>
    </main>
  );
}
