-- Phase 1.1: Security hardening (email, PoW challenges, role/disabled) & Admin console
-- Apply remotely: npx wrangler d1 migrations apply seriesoftubes-db --remote

ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique
  ON users(email) WHERE email IS NOT NULL AND email != '';

CREATE TABLE IF NOT EXISTS pow_challenges (
  id TEXT PRIMARY KEY,
  salt TEXT NOT NULL,
  bits INTEGER NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_pow_expires ON pow_challenges(expires_at);
