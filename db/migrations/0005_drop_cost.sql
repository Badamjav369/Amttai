-- The price (cheap / mid) was a guess by whoever added the recipe. The card now shows how many ingredients it has,
-- counted from the ingredients table.
ALTER TABLE recipes DROP COLUMN cost;
