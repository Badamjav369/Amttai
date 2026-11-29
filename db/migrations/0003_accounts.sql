-- Accounts. A person signs in with an email and password, or with Google (google_id is Google's id for them).
-- A recipe now belongs to the account that added it (recipes.user_id), so the secret each browser used to hold
-- (owner_hash) is gone.
ALTER TABLE users ADD COLUMN google_id TEXT;
CREATE UNIQUE INDEX users_by_google ON users (google_id);
ALTER TABLE recipes DROP COLUMN owner_hash;
