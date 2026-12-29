-- Phase 1: Auth + Cloud Saves (Cloudflare D1)
-- Apply locally:  npx wrangler d1 migrations apply seriesoftubes-db --local
-- Apply remotely: npx wrangler d1 migrations apply seriesoftubes-db --remote

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS cloud_slots (
  user_id TEXT NOT NULL,
  slot_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  asn INTEGER NOT NULL DEFAULT 0,
  mode TEXT NOT NULL DEFAULT 'normal',
  preset TEXT,
  scn TEXT,
  tier TEXT,
  day INTEGER NOT NULL DEFAULT 0,
  cash REAL NOT NULL DEFAULT 0,
  game_version TEXT NOT NULL DEFAULT '',
  branch_version TEXT NOT NULL DEFAULT '',
  rev INTEGER NOT NULL DEFAULT 1,
  sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, slot_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cloud_slots_user_upd ON cloud_slots(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS cloud_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  slot_id TEXT NOT NULL,
  rev INTEGER NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  day INTEGER NOT NULL DEFAULT 0,
  cash REAL NOT NULL DEFAULT 0,
  game_version TEXT NOT NULL DEFAULT '',
  branch_version TEXT NOT NULL DEFAULT '',
  sha256 TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  r2_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, slot_id, rev),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cloud_snaps_slot_rev ON cloud_snapshots(user_id, slot_id, rev DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  k TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
