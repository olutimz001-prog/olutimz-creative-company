import path from "node:path";

/** Database and uploads live here. Back this folder up; it is never served directly.
 * On Vercel only /tmp can be written to, and it is wiped often: that is for looking at the pages, never for real accounts. */
export const DATA_DIR = process.env.DATA_DIR || (process.env.VERCEL ? "/tmp/data" : "") || path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
