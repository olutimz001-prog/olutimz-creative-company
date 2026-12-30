import { one } from "./db";

export const CONTACT = "contact_email";
/** Where people can write to the company. Empty until an owner adds it on the admin page. */
export const contactEmail = () => one<{ value: string }>("SELECT value FROM settings WHERE key = ?", CONTACT)?.value ?? "";