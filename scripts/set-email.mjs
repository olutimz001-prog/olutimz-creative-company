// Connects the Gmail account the site sends from: npm run set-email
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import readline from "node:readline";
import nodemailer from "nodemailer";

const file = process.env.ENV_FILE || path.join(import.meta.dirname, "..", ".env.local");
let text = existsSync(file) ? readFileSync(file, "utf8") : "";
const lines = readline.createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const saved = (name) => new RegExp(`^${name}=(.*)$`, "m").exec(text)?.[1].trim() ?? "";
const save = (name, value) => {
  const line = new RegExp(`^${name}=.*$`, "m");
  text = line.test(text) ? text.replace(line, `${name}=${value}`) : `${text.trimEnd()}\n${name}=${value}\n`;
};
async function ask(question) {
  console.log(`\n${question}`);
  const { value, done } = await lines.next();
  if (done) {
    console.error("Stopped. Nothing was saved.");
    process.exit(1);
  }
  return value.trim();
}

const user = saved("EMAIL_USER") || (await ask("Type the Gmail address the site sends from, then press Enter."));
console.log(`\nThe site will send from ${user}.`);
while (true) {
  const pass = (await ask("Paste the 16-letter app password from Google, then press Enter. (Not your normal Gmail password.)")).replace(/\s/g, "");
  if (!/^[a-z]{16}$/i.test(pass)) {
    console.log(`That has ${pass.length} characters, but an app password is 16 letters. Copy it from Google again.`);
    continue;
  }
  console.log("\nTrying it...");
  try {
    const local = process.env.EMAIL_HOST === "127.0.0.1"; // the pretend mail server in tests
    const mail = nodemailer.createTransport({ ...(local ? { host: "127.0.0.1", port: Number(process.env.EMAIL_PORT), ignoreTLS: true } : { host: "smtp.gmail.com", port: 465, secure: true }), auth: { user, pass }, connectionTimeout: 15_000 });
    await mail.sendMail({ from: user, to: user, subject: "Your site can send emails", text: "This is a test from your gallery site. Everything is connected." });
  } catch (err) {
    console.log(err.responseCode === 535 ? "Google didn't accept that password. Check that you're using an app password for this same Gmail account." : `Couldn't connect to Gmail (${err.code ?? "unknown problem"}). Check your internet.`);
    continue;
  }
  save("EMAIL_USER", user);
  save("EMAIL_APP_PASSWORD", pass);
  writeFileSync(file, text);
  console.log(`\nDone. A test email is on its way to ${user}.`);
  process.exit(0);
}
