-- A rating can carry a few words and a photo of the dish the person made from the recipe (a review). Still one per
-- person per recipe: rating again changes it. D1 keeps the photo URL and its R2 key (deleted when it is replaced, when
-- the review goes, and with the recipe or the account).
ALTER TABLE ratings ADD COLUMN comment TEXT;
ALTER TABLE ratings ADD COLUMN photo TEXT;
ALTER TABLE ratings ADD COLUMN photo_key TEXT;
ALTER TABLE ratings ADD COLUMN updated_at TEXT;
CREATE INDEX ratings_newest ON ratings (recipe_id, created_at DESC);
