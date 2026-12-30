import path from "node:path";

/** Database and uploads live here. Back this folder up; it is never served directly. */
export const DATA_DIR = process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
