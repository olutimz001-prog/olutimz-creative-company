// Connects the company's Paystack account in test mode: npm run set-paystack
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";

const file = process.env.ENV_FILE || path.join(import.meta.dirname, "..", ".env.local");
const api = process.env.PAYSTACK_TEST_SERVER || "https://api.paystack.co"; // the pretend Paystack in tests
const NAME = "PAYSTACK_SECRET_KEY";

console.log("\nPaste the TEST SECRET KEY from Paystack, then press Enter. It starts with sk_test_");
for await (const typed of readline.createInterface({ input: process.stdin })) {
  const key = typed.trim();
  if (!/^sk_test_\w{20,}$/.test(key)) {
    console.log(
      key.startsWith("pk_") ? "That is the public key. Copy the SECRET key instead."
      : key.startsWith("sk_live_") ? "That is a live key, which moves real money. Copy the TEST secret key for now."
      : "That isn't a test secret key. It starts with sk_test_. Copy it again.",
    );
    continue;
  }
  console.log("\nTrying it...");
  let status;
  try {
    status = (await fetch(`${api}/balance`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15_000) })).status;
  } catch {
    console.log("Couldn't reach Paystack. Check your internet, then paste the key again.");
    continue;
  }
  if (status !== 200) {
    console.log(status === 401 ? "Paystack didn't accept that key. Copy it again." : `Paystack answered with a problem (${status}). Wait a minute, then paste the key again.`);
    continue;
  }
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  const line = new RegExp(`^${NAME}=.*$`, "m");
  writeFileSync(file, line.test(text) ? text.replace(line, `${NAME}=${key}`) : `${text.trimEnd()}\n${NAME}=${key}\n`);
  console.log("\nDone. Paystack is connected in test mode. No real money can move.");
  process.exit(0);
}
console.error("Stopped. Nothing was saved.");
process.exit(1);
