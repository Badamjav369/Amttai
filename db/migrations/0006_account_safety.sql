-- Account safety: a verified email, one-time links for "verify" and "forgot password", and a counter for failed tries.
-- Everyone who signed up before this is treated as verified (they signed in with it already).
ALTER TABLE users ADD COLUMN email_verified_at TEXT;
UPDATE users SET email_verified_at = created_at;

-- the link sent by email holds a random token; only its SHA-256 is kept here (like sessions). One use, then deleted.
CREATE TABLE email_tokens (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('verify', 'reset')),
  expires_at TEXT NOT NULL
);
CREATE INDEX email_tokens_user ON email_tokens(user_id, kind);

-- failed sign-ins, sign-ups and mails asked for, per key (an email or an address) until reset_at
CREATE TABLE auth_attempts (
  key      TEXT PRIMARY KEY,
  count    INTEGER NOT NULL,
  reset_at TEXT NOT NULL
);
