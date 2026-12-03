// The database on its own: what the schema refuses, what hangs on what, and the rating that follows the ratings.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { openD1 } from "../scripts/local-bindings.mjs";
import { seed } from "../scripts/seed.mjs";
import { fileURLToPath } from "node:url"; // a real path on Windows too (URL.pathname is "/D:/…%20…")

let db;
let made;
const one = (sql, ...p) => db.prepare(sql).bind(...p).first();
const run = (sql, ...p) => db.prepare(sql).bind(...p).run();
const count = async (table, where = "1", ...p) => (await one(`SELECT count(*) AS n FROM ${table} WHERE ${where}`, ...p)).n;

beforeEach(async () => {
  db = openD1(":memory:", fileURLToPath(new URL("../db/migrations", import.meta.url)));
  made = await seed({ DB: db });
  await run("INSERT INTO users (id, name, email) VALUES ('u1', 'Бат', 'bat@example.com'), ('u2', 'Сарнай', 'sarnai@example.com')");
});

test("the thirteen tables exist and the test data is spread over them", async () => {
  const names = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != 'd1_migrations' ORDER BY name").all()).results.map((r) => r.name);
  assert.deepEqual(names, ["auth_attempts", "email_tokens", "follows", "ingredients", "orders", "ratings", "recipe_categories", "recipes", "reports", "saved_recipes", "sessions", "steps", "users"]);
  assert.equal(await count("recipes"), made.recipes);
  assert.equal(await count("users"), made.users + 2);
  assert.equal(await count("ratings"), made.ratings);
  assert.equal(await count("saved_recipes"), made.saved);
  assert.ok((await count("ingredients")) >= 15 && (await count("steps")) >= 15 && (await count("recipe_categories")) >= 15);
  assert.deepEqual((await db.prepare("SELECT category_id FROM recipe_categories WHERE recipe_id = 'egg-ramen' ORDER BY position").all()).results.map((r) => r.category_id), ["soup", "boiled", "fast"]);
});

test("an email is one person, whatever its letter case", async () => {
  await assert.rejects(run("INSERT INTO users (id, name, email) VALUES ('u3', 'X', 'BAT@example.com')"), /UNIQUE/);
});

test("saving needs a real person and a real recipe, and only once", async () => {
  await run("INSERT INTO saved_recipes (user_id, recipe_id) VALUES ('u1', 'buuz')");
  await assert.rejects(run("INSERT INTO saved_recipes (user_id, recipe_id) VALUES ('u1', 'buuz')"), /UNIQUE|PRIMARY/);
  await assert.rejects(run("INSERT INTO saved_recipes (user_id, recipe_id) VALUES ('u1', 'no-such')"), /FOREIGN/);
  await assert.rejects(run("INSERT INTO saved_recipes (user_id, recipe_id) VALUES ('nobody', 'buuz')"), /FOREIGN/);
});

test("the rating of a recipe follows its ratings (waffles: nobody has rated it yet)", async () => {
  await run("INSERT INTO ratings (user_id, recipe_id, stars) VALUES ('u1', 'waffles', 5)");
  assert.deepEqual(await one("SELECT rating, rating_count FROM recipes WHERE id = 'waffles'"), { rating: 5, rating_count: 1 });
  await run("INSERT INTO ratings (user_id, recipe_id, stars) VALUES ('u2', 'waffles', 3)");
  assert.deepEqual(await one("SELECT rating, rating_count FROM recipes WHERE id = 'waffles'"), { rating: 4, rating_count: 2 });
  await run("UPDATE ratings SET stars = 1 WHERE user_id = 'u2' AND recipe_id = 'waffles'");
  assert.equal((await one("SELECT rating FROM recipes WHERE id = 'waffles'")).rating, 3);
  await run("DELETE FROM ratings WHERE user_id = 'u1'");
  assert.deepEqual(await one("SELECT rating, rating_count FROM recipes WHERE id = 'waffles'"), { rating: 1, rating_count: 1 });
  await assert.rejects(run("INSERT INTO ratings (user_id, recipe_id, stars) VALUES ('u1', 'waffles', 6)"), /CHECK/);
  await assert.rejects(run("INSERT INTO ratings (user_id, recipe_id, stars) VALUES ('u2', 'waffles', 2)"), /UNIQUE|PRIMARY/, "one rating per person");
});

test("deleting a recipe takes what hangs on it; deleting a person keeps their recipes", async () => {
  await run("INSERT INTO ratings (user_id, recipe_id, stars) VALUES ('u1', 'buuz', 4)");
  await run("INSERT INTO saved_recipes (user_id, recipe_id) VALUES ('u2', 'buuz')");
  await run("DELETE FROM recipes WHERE id = 'buuz'");
  for (const table of ["ingredients", "steps", "recipe_categories", "ratings", "saved_recipes"]) assert.equal(await count(table, "recipe_id = 'buuz'"), 0, table);

  await run("UPDATE recipes SET user_id = 'u1', author = 'Бат' WHERE id = 'egg-ramen'");
  await run("INSERT INTO sessions (id, user_id, expires_at) VALUES ('s1', 'u1', '2030-01-01T00:00:00Z')");
  await run("INSERT INTO saved_recipes (user_id, recipe_id) VALUES ('u1', 'egg-ramen')");
  await run("DELETE FROM users WHERE id = 'u1'");
  assert.deepEqual(await one("SELECT user_id, author FROM recipes WHERE id = 'egg-ramen'"), { user_id: null, author: "Бат" });
  assert.equal(await count("sessions"), 0);
  assert.equal(await count("saved_recipes", "user_id = 'u1'"), 0);
});

test("a recipe cannot have two ingredients or steps in one place", async () => {
  await assert.rejects(run("INSERT INTO steps (recipe_id, position, text_mn, text_en) VALUES ('buuz', 0, 'a', 'a')"), /UNIQUE/);
  await assert.rejects(run("INSERT INTO ingredients (recipe_id, position, name_mn, name_en) VALUES ('buuz', 0, 'a', 'a')"), /UNIQUE/);
});
