-- "Report this recipe": one report per person per recipe, with a reason and an optional note. The team reads them in D1
-- (see README). A report goes away with its recipe; when the person who sent it deletes their account it stays, unnamed.
CREATE TABLE reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id  TEXT NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  user_id    TEXT REFERENCES users (id) ON DELETE SET NULL,
  reason     TEXT NOT NULL CHECK (reason IN ('spam', 'offensive', 'wrong', 'copied', 'other')),
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (recipe_id, user_id)
);
CREATE INDEX reports_newest ON reports (created_at DESC);
