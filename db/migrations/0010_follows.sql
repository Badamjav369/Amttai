-- Following people: one row = "follower_id follows followee_id". A person cannot follow themselves, and
-- the same pair is stored once. When either account is deleted its rows go with it.
CREATE TABLE follows (
  follower_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  followee_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (follower_id, followee_id),
  CHECK (follower_id != followee_id)
);
CREATE INDEX follows_followee ON follows (followee_id);
CREATE INDEX follows_follower ON follows (follower_id, created_at DESC);
