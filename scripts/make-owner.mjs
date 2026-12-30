// Turns an existing account into an owner account: npm run make-owner -- someone@example.com
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const email = (process.argv[2] ?? "").trim().toLowerCase();
const dataDir = process.env.DATA_DIR || path.join(import.meta.dirname, "..", "data");
const db = new DatabaseSync(path.join(dataDir, "app.db"));
db.exec("PRAGMA busy_timeout = 5000;");
const result = db.prepare("UPDATE users SET role = 'admin', requested_plan = NULL WHERE email = ? AND status = 'active'").run(email);
if (!result.changes) {
  console.error("No active account uses that email. Sign up with it first.");
  process.exit(1);
}
console.log(`${email} is now an owner.`);
