-- A short word about the dish, written by its cook if they like: what it tastes like, who it suits, why it is good
-- for you. NULL when there is none. Like the title, a recipe someone adds has the same text on both sides until it is
-- translated (backend/translate.js). The form allows 300 letters; the columns leave room for a longer translation.
ALTER TABLE recipes ADD COLUMN about_mn TEXT CHECK (about_mn IS NULL OR length(about_mn) BETWEEN 1 AND 400);
ALTER TABLE recipes ADD COLUMN about_en TEXT CHECK (about_en IS NULL OR length(about_en) BETWEEN 1 AND 400);
