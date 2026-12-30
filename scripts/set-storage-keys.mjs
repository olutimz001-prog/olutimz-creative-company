// Saves the cloud storage keys in .env.local and tests them: npm run set-storage-keys
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";

const file = process.env.ENV_FILE || path.join(import.meta.dirname, "..", ".env.local");
let text = readFileSync(file, "utf8");
const rl = readline.createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator]();

async function ask(label, name, length) {
  const line = new RegExp(`^${name}=(.*)$`, "m");
  const current = line.exec(text)?.[1].trim() ?? "";
  while (true) {
    console.log(`\nPaste the ${label}, then press Enter.${current.length === length ? " Or just press Enter to keep the saved one." : ""}`);
    const { value, done } = await lines.next();
    if (done) {
      console.error("Stopped. Nothing was saved.");
      process.exit(1);
    }
    const key = value.trim() || current;
    if (key.length === length && /^[0-9a-f]+$/i.test(key)) {
      text = line.test(text) ? text.replace(line, `${name}=${key}`) : `${text.trimEnd()}\n${name}=${key}\n`;
      return;
    }
    console.log(`That has ${key.length} characters, but it should be ${length} letters and numbers. Use Cloudflare's copy button and try again.`);
  }
}

await ask("Access Key ID", "S3_ACCESS_KEY_ID", 32);
await ask("Secret Access Key", "S3_SECRET_ACCESS_KEY", 64);
rl.close();
writeFileSync(file, text);
console.log("\nSaved. Testing the connection...");
const result = spawnSync(process.execPath, [`--env-file=${file}`, path.join(import.meta.dirname, "check-storage.mjs")], { stdio: ["ignore", "inherit", "inherit"] });
process.exit(result.status ?? 1);