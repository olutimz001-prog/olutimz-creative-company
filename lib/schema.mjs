// Shared by the app and scripts/create-admin.mjs.
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'photographer',
  status TEXT NOT NULL DEFAULT 'active',
  storage_limit INTEGER NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  requested_plan TEXT,
  plan_until INTEGER, -- when the paid or free month ends; empty means no end date
  email_confirmed INTEGER NOT NULL DEFAULT 0,
  free_month INTEGER NOT NULL DEFAULT 0, -- no longer offered. 1: still on one from before, 2: had one
  over_since INTEGER, -- since when they have had more files than they pay for (lib/cleanup.ts)
  over_warned INTEGER NOT NULL DEFAULT 0, -- how many warnings were emailed since then
  over_warned_at INTEGER NOT NULL DEFAULT 0,
  over_space INTEGER NOT NULL DEFAULT 0, -- the space the last warning named
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
-- Links sent by email. Each works once, and only while the account still has that address.
CREATE TABLE IF NOT EXISTS email_links (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, -- 'confirm' or 'reset'
  email TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS galleries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  event_date TEXT,
  password_hash TEXT,
  allow_downloads INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 0,
  allow_favorites INTEGER NOT NULL DEFAULT 1,
  ask_email INTEGER NOT NULL DEFAULT 0,
  cover_media_id TEXT,
  design TEXT NOT NULL DEFAULT '', -- the choices in lib/design.ts, as JSON
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS galleries_user ON galleries(user_id);
CREATE TABLE IF NOT EXISTS media (
  id TEXT PRIMARY KEY,
  gallery_id TEXT NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  width INTEGER,
  height INTEGER,
  has_poster INTEGER NOT NULL DEFAULT 0,
  duration REAL,
  error TEXT,
  location TEXT NOT NULL DEFAULT 'local',
  status TEXT NOT NULL DEFAULT 'uploading',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS media_gallery ON media(gallery_id);
-- One browser that opened a gallery. The email is what the person typed; it isn't checked.
CREATE TABLE IF NOT EXISTS visitors (
  id TEXT PRIMARY KEY,
  gallery_id TEXT NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  email TEXT,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL, -- set when it is the photographer or an owner
  created_at INTEGER NOT NULL,
  UNIQUE (gallery_id, token_hash)
);
CREATE TABLE IF NOT EXISTS favorites (
  visitor_id TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (visitor_id, media_id)
);
CREATE INDEX IF NOT EXISTS favorites_media ON favorites(media_id);
CREATE TABLE IF NOT EXISTS downloads (
  id INTEGER PRIMARY KEY,
  gallery_id TEXT NOT NULL REFERENCES galleries(id) ON DELETE CASCADE,
  visitor_id TEXT REFERENCES visitors(id) ON DELETE SET NULL,
  media_id TEXT REFERENCES media(id) ON DELETE SET NULL,
  filename TEXT, -- empty means the whole gallery
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS downloads_gallery ON downloads(gallery_id);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL,
  amount TEXT NOT NULL, -- as the photographer saw it, such as "$5"
  status TEXT NOT NULL DEFAULT 'waiting',
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS payments_waiting ON payments(user_id) WHERE status = 'waiting';
-- The card charged each month for the plan. Only Paystack has the card number; the code works only with our key.
CREATE TABLE IF NOT EXISTS cards (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL, -- the plan the person agreed to pay for
  code TEXT NOT NULL,
  email TEXT NOT NULL,
  brand TEXT NOT NULL,
  last4 TEXT NOT NULL,
  expires TEXT NOT NULL, -- such as 08/2030
  failures INTEGER NOT NULL DEFAULT 0, -- in a row, for the month that is due
  next_try INTEGER NOT NULL DEFAULT 0,
  reminded INTEGER NOT NULL DEFAULT 0, -- the plan_until that a reminder was sent for
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS charges (
  reference TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, -- check: a small charge, given back; first: a month paid on the card page; renew: a later month
  plan TEXT NOT NULL,
  amount INTEGER NOT NULL, -- in kobo
  status TEXT NOT NULL DEFAULT 'started', -- started, paid or failed
  refund TEXT NOT NULL DEFAULT '', -- due or done
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS charges_user ON charges(user_id);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

/** Creates the tables, and adds the newer columns to databases made before they existed. */
export function setUpDatabase(db) {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(SCHEMA);
    const has = new Set(db.prepare("PRAGMA table_info(users)").all().map((c) => c.name));
    if (!has.has("plan_until")) db.exec("ALTER TABLE users ADD COLUMN plan_until INTEGER");
    if (!has.has("free_month")) db.exec("ALTER TABLE users ADD COLUMN free_month INTEGER NOT NULL DEFAULT 0");
    if (!has.has("over_since")) {
      db.exec("ALTER TABLE users ADD COLUMN over_since INTEGER; ALTER TABLE users ADD COLUMN over_warned INTEGER NOT NULL DEFAULT 0; ALTER TABLE users ADD COLUMN over_warned_at INTEGER NOT NULL DEFAULT 0");
    }
    if (!has.has("over_space")) db.exec("ALTER TABLE users ADD COLUMN over_space INTEGER NOT NULL DEFAULT 0");
    // Accounts from before this check existed are trusted as they are.
    if (!has.has("email_confirmed")) db.exec("ALTER TABLE users ADD COLUMN email_confirmed INTEGER NOT NULL DEFAULT 0; UPDATE users SET email_confirmed = 1");
    const inGalleries = new Set(db.prepare("PRAGMA table_info(galleries)").all().map((c) => c.name));
    if (!inGalleries.has("design")) db.exec("ALTER TABLE galleries ADD COLUMN design TEXT NOT NULL DEFAULT ''");
    if (!inGalleries.has("allow_favorites")) db.exec("ALTER TABLE galleries ADD COLUMN allow_favorites INTEGER NOT NULL DEFAULT 1");
    if (!inGalleries.has("ask_email")) db.exec("ALTER TABLE galleries ADD COLUMN ask_email INTEGER NOT NULL DEFAULT 0");
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
