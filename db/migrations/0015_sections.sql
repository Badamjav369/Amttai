-- Subtitles inside the ingredients and the steps ("Filling", "Dough", "Dipping sauce"), the way cookbooks split a long
-- recipe. A section is a name on each row, not a row of its own: rows next to each other with the same name are one
-- section, NULL is none. So the number of ingredients, their order and their amounts mean what they meant before.
-- Like every text a person writes, a new section has the same words on both sides until it is translated
-- (backend/translate.js). The form allows 60 letters; the columns leave room for a longer translation.
ALTER TABLE ingredients ADD COLUMN section_mn TEXT CHECK (section_mn IS NULL OR length(section_mn) BETWEEN 1 AND 80);
ALTER TABLE ingredients ADD COLUMN section_en TEXT CHECK (section_en IS NULL OR length(section_en) BETWEEN 1 AND 80);
ALTER TABLE steps ADD COLUMN section_mn TEXT CHECK (section_mn IS NULL OR length(section_mn) BETWEEN 1 AND 80);
ALTER TABLE steps ADD COLUMN section_en TEXT CHECK (section_en IS NULL OR length(section_en) BETWEEN 1 AND 80);
