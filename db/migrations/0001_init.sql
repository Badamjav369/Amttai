-- The whole schema. Eight tables:
--
--   users ──< sessions
--     │
--     ├──< recipes ──< recipe_categories
--     │        │ ├──< ingredients
--     │        │ └──< steps
--     ├──< saved_recipes >── recipes
--     └──< ratings >──────── recipes
--
-- Ids of people and sessions are random text (never a counter that can be guessed). Times are ISO 8601 UTC text.
-- Deleting a recipe or a user removes the rows that hang on it (ON DELETE CASCADE); a deleted user's recipes stay
-- (user_id becomes NULL, the author's name stays). D1 enforces foreign keys.

-- ---------- people ----------
-- password_hash is NULL for someone who only signs in through another service.
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE CHECK (length(email) BETWEEN 3 AND 254),
  password_hash TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- A signed-in browser. id is the SHA-256 of the secret in the cookie, so a leaked table cannot be used to sign in.
CREATE TABLE sessions (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX sessions_by_user ON sessions (user_id);
CREATE INDEX sessions_by_expiry ON sessions (expires_at);

-- ---------- recipes ----------
--   user_id      who added it (NULL: its author's account is gone)
--   author       the name shown on the page
--   photo        the URL the browser loads: /api/media/<key>
--   media_key    the R2 key of an uploaded photo, so it can be deleted with the recipe
--   owner_hash   SHA-256 of the secret the browser got when it created the recipe (before accounts: whoever holds
--                the secret may delete the recipe). NULL for the starter set and for recipes of an account.
--   rating       the average of ratings.stars, NULL until someone rates (the starter set starts with its own value);
--                rating_count how many ratings. Both are kept by the triggers at the end of this file.
-- A recipe someone adds has the same text in title_mn and title_en: it is shown in the language it was written in.
CREATE TABLE recipes (
  id           TEXT PRIMARY KEY CHECK (length(id) BETWEEN 3 AND 80),
  user_id      TEXT REFERENCES users (id) ON DELETE SET NULL,
  author       TEXT CHECK (author IS NULL OR length(author) <= 40),
  title_mn     TEXT NOT NULL CHECK (length(title_mn) BETWEEN 1 AND 120),
  title_en     TEXT NOT NULL CHECK (length(title_en) BETWEEN 1 AND 120),
  tone         TEXT NOT NULL CHECK (tone IN ('peach', 'sage', 'butter', 'berry', 'sky', 'lavender')),
  minutes      INTEGER NOT NULL CHECK (minutes BETWEEN 1 AND 600),
  servings     INTEGER NOT NULL CHECK (servings BETWEEN 1 AND 20),
  kcal         INTEGER CHECK (kcal IS NULL OR kcal BETWEEN 0 AND 5000),
  cost         TEXT NOT NULL CHECK (cost IN ('cheap', 'mid')),
  photo        TEXT,
  media_key    TEXT,
  owner_hash   TEXT,
  rating       REAL CHECK (rating IS NULL OR rating BETWEEN 0 AND 5),
  rating_count INTEGER NOT NULL DEFAULT 0 CHECK (rating_count >= 0),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX recipes_by_created ON recipes (created_at DESC);
CREATE INDEX recipes_by_user ON recipes (user_id);

-- The categories of a recipe (ids from frontend/js/data/categories.js: "soup", "fast", …). position 0 is the main
-- one: it sets the recipe's tone and the small label on its card.
CREATE TABLE recipe_categories (
  recipe_id   TEXT NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  category_id TEXT NOT NULL CHECK (length(category_id) BETWEEN 1 AND 30),
  position    INTEGER NOT NULL CHECK (position >= 0),
  PRIMARY KEY (recipe_id, category_id)
);
CREATE INDEX recipe_categories_by_category ON recipe_categories (category_id);

-- amount is NULL for "to taste"; unit is an id from the site's list ("g", "tbsp", "pcs") or '' for none.
CREATE TABLE ingredients (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id TEXT NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  position  INTEGER NOT NULL CHECK (position >= 0),
  amount    REAL CHECK (amount IS NULL OR amount > 0),
  unit      TEXT NOT NULL DEFAULT '',
  name_mn   TEXT NOT NULL CHECK (length(name_mn) BETWEEN 1 AND 80),
  name_en   TEXT NOT NULL CHECK (length(name_en) BETWEEN 1 AND 80),
  UNIQUE (recipe_id, position)
);

CREATE TABLE steps (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id TEXT NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  position  INTEGER NOT NULL CHECK (position >= 0),
  text_mn   TEXT NOT NULL CHECK (length(text_mn) BETWEEN 1 AND 600),
  text_en   TEXT NOT NULL CHECK (length(text_en) BETWEEN 1 AND 600),
  UNIQUE (recipe_id, position)
);

-- ---------- what people do with recipes ----------
CREATE TABLE saved_recipes (
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  recipe_id  TEXT NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, recipe_id)
);
CREATE INDEX saved_recipes_newest ON saved_recipes (user_id, created_at DESC);

-- One rating per person per recipe (rating again = UPDATE).
CREATE TABLE ratings (
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  recipe_id  TEXT NOT NULL REFERENCES recipes (id) ON DELETE CASCADE,
  stars      INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (user_id, recipe_id)
);
CREATE INDEX ratings_by_recipe ON ratings (recipe_id);

-- recipes.rating and rating_count follow the ratings table by themselves, whatever writes to it.
CREATE TRIGGER ratings_added AFTER INSERT ON ratings BEGIN
  UPDATE recipes SET
    rating = (SELECT avg(stars) FROM ratings WHERE recipe_id = NEW.recipe_id),
    rating_count = (SELECT count(*) FROM ratings WHERE recipe_id = NEW.recipe_id)
  WHERE id = NEW.recipe_id;
END;
CREATE TRIGGER ratings_changed AFTER UPDATE OF stars ON ratings BEGIN
  UPDATE recipes SET rating = (SELECT avg(stars) FROM ratings WHERE recipe_id = NEW.recipe_id) WHERE id = NEW.recipe_id;
END;
CREATE TRIGGER ratings_removed AFTER DELETE ON ratings BEGIN
  UPDATE recipes SET
    rating = (SELECT avg(stars) FROM ratings WHERE recipe_id = OLD.recipe_id),
    rating_count = (SELECT count(*) FROM ratings WHERE recipe_id = OLD.recipe_id)
  WHERE id = OLD.recipe_id;
END;
