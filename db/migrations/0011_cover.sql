-- A person can add a cover picture to their profile (the wide picture at the top). Like the photo, D1 keeps the URL
-- and the R2 key, so the old picture can be deleted when they change it.
ALTER TABLE users ADD COLUMN cover TEXT;
ALTER TABLE users ADD COLUMN cover_key TEXT;
