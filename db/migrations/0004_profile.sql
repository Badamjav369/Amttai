-- A person can add a photo of themselves. D1 keeps the URL and the R2 key (so the old photo can be deleted when
-- they change it).
ALTER TABLE users ADD COLUMN photo TEXT;
ALTER TABLE users ADD COLUMN media_key TEXT;
