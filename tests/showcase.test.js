// The test people (scripts/showcase.mjs) really sit at the levels they are named for.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { showcase } from "../scripts/showcase.mjs";
import { achievementsOf, rankOf } from "../frontend/js/core/achievements.js";
import { RECIPE_CATEGORIES } from "../frontend/js/data/categories.js";

const base = JSON.parse(readFileSync(new URL("../db/seed/recipes.json", import.meta.url), "utf8"));
const { users, recipes, follows } = showcase(base, { owner: { name: "Тест" } });
// order of ACHIEVEMENTS: cook, loved, star, variety, easy, photo
const levels = (key) => {
  const mine = recipes.filter((r) => r.author === key).map((r) => ({ cats: r.cats, minutes: r.minutes, ingredientCount: r.ingredients.length, ratingCount: Object.keys(r.ratings).length, photo: r.photo }));
  return achievementsOf({ recipes: mine, followers: follows.filter(([, to]) => to === key).length }).map((a) => a.level);
};

test("every rank, and one Хан боргоцой more than the three champion's seals; every level of what is cheap to show", () => {
  for (const key of ["owner", "pineapple", "pineapple2", "pineapple3"]) assert.deepEqual(levels(key), [4, 5, 5, 5, 4, 4], key);
  assert.deepEqual(levels("mango"), [2, 5, 5, 5, 2, 2]);
  assert.deepEqual(levels("grape"), [1, 4, 4, 4, 1, 1]);
  assert.deepEqual(levels("cherry"), [1, 3, 3, 3, 1, 1]);
  assert.deepEqual(levels("strawberry"), [1, 1, 2, 1, 1, 1]);
  assert.deepEqual(levels("seed"), [1, 0, 1, 0, 0, 0]);
  assert.deepEqual(levels("mixed"), [1, 2, 0, 2, 0, 1], "some are still locked");
  const rank = (key) => rankOf(levels(key).reduce((n, l) => n + l, 0));
  assert.deepEqual(["pineapple", "mango", "grape", "cherry", "strawberry", "seed"].map(rank), [5, 4, 3, 2, 1, 0], "every rank");
  // followers, ratings and categories: every level 1–5 is someone's
  for (const at of [1, 2, 3]) assert.deepEqual([...new Set(["pineapple", "mango", "grape", "cherry", "strawberry", "seed", "mixed"].map((k) => levels(k)[at]).filter(Boolean))].sort(), [1, 2, 3, 4, 5], `achievement ${at}`);
  const followers = (key) => follows.filter(([, to]) => to === key).length;
  assert.ok(followers("owner") > followers("pineapple"), "the owner leads");
  assert.ok(!users.some((u) => u.key === "owner" || u.key === "pineapple4"), "with an owner: the owner's account is not made here, three pineapples are enough");
  const alone = showcase(base);
  assert.equal(alone.recipes.filter((r) => r.author === "owner").length, 0, "no owner: no owner's recipes");
  assert.ok(alone.users.some((u) => u.key === "pineapple4"), "no owner: a fourth pineapple");
  assert.ok(recipes.length <= 230, "not too many recipes");
});

test("the data holds together: unique ids and emails, known people, valid categories, nobody rates or follows themselves", () => {
  const keys = new Set(users.map((u) => u.key));
  assert.equal(keys.size, users.length);
  keys.add("owner"); // the existing account the top set goes to
  assert.equal(new Set(users.map((u) => u.email)).size, users.length);
  assert.equal(new Set(recipes.map((r) => r.id)).size, recipes.length);
  assert.ok(!recipes.some((r) => base.some((b) => b.id === r.id)), "no clash with the starter recipes");
  const cats = new Set(RECIPE_CATEGORIES.map((c) => c.id));
  for (const r of recipes) {
    assert.ok(keys.has(r.author) && r.cats.every((c) => cats.has(c)), r.id);
    assert.ok(Object.keys(r.ratings).every((who) => keys.has(who) && who !== r.author), r.id);
  }
  assert.ok(follows.every(([a, b]) => keys.has(a) && keys.has(b) && a !== b));
  assert.equal(new Set(follows.map((f) => f.join())).size, follows.length);
});
