// Creates the company's admin account: npm run create-admin
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "../lib/password.mjs";
import { setUpDatabase } from "../lib/schema.mjs";

let { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
if (!email || !password) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  email = await rl.question("Admin email: ");
  password = await rl.question("Admin password (8+ characters, shown as you type): ");
  rl.close();
}
email = email.trim().toLowerCase();
if (!email.includes("@") || password.length < 8) {
  console.error("Enter a valid email and a password of at least 8 characters.");
  process.exit(1);
}

const dataDir = process.env.DATA_DIR || path.join(import.meta.dirname, "..", "data");
mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, "app.db"));
db.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;");
setUpDatabase(db);
const result = db
  .prepare(
    `INSERT OR IGNORE INTO users (id, name, email, password_hash, role, storage_limit, created_at)
     VALUES (?, 'Admin', ?, ?, 'admin', ?, ?)`,
  )
  .run(randomBytes(12).toString("hex"), email, await hashPassword(password), 10 * 1024 ** 3, Date.now());
if (!result.changes) {
  console.error("That email already has an account. Use a different one.");
  process.exit(1);
}
console.log(`Admin created. Log in at /login as ${email}`);
