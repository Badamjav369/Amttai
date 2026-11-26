-- Recipes. One row per recipe; the lists inside it (ingredients, steps) are JSON because they are always read
-- and written together with the recipe and never searched on their own.
--   cats         space-separated category ids from frontend/js/data/categories.js ("soup boiled")
--   ingredients  [{ "amount": 2 | null, "unit": "tbsp" | "", "name": { "mn": "…", "en": "…" } }]
--   steps        [{ "mn": "…", "en": "…" }]
--   photo        the URL the browser loads: /assets/recipes/<id>.webp (the starter set) or /api/media/<key> (uploads)
--   media_key    the R2 key of an uploaded photo, so it can be deleted with the recipe
--   owner_hash   SHA-256 of the secret the browser got when it created the recipe (no accounts yet: whoever holds
--                the secret may delete the recipe). NULL for the starter set.
-- A recipe someone adds has the same text in title_mn and title_en: it is shown in the language it was written in.
CREATE TABLE recipes (
  id          TEXT PRIMARY KEY CHECK (length(id) BETWEEN 3 AND 80),
  title_mn    TEXT NOT NULL CHECK (length(title_mn) BETWEEN 1 AND 120),
  title_en    TEXT NOT NULL CHECK (length(title_en) BETWEEN 1 AND 120),
  author      TEXT CHECK (author IS NULL OR length(author) <= 40),
  tone        TEXT NOT NULL CHECK (tone IN ('peach', 'sage', 'butter', 'berry', 'sky', 'lavender')),
  minutes     INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 600),
  servings    INTEGER NOT NULL CHECK (servings BETWEEN 1 AND 20),
  kcal        INTEGER CHECK (kcal IS NULL OR kcal BETWEEN 0 AND 5000),
  cost        TEXT NOT NULL CHECK (cost IN ('cheap', 'mid')),
  cats        TEXT NOT NULL CHECK (length(cats) BETWEEN 2 AND 120),
  rating      REAL CHECK (rating IS NULL OR rating BETWEEN 0 AND 5),
  photo       TEXT,
  media_key   TEXT,
  ingredients TEXT NOT NULL CHECK (json_valid(ingredients)),
  steps       TEXT NOT NULL CHECK (json_valid(steps)),
  owner_hash  TEXT,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX recipes_by_created ON recipes (created_at DESC);
