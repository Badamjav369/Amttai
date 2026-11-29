// Achievements are collected from what a person did: recipes added, ratings, followers.
import test from "node:test";
import assert from "node:assert/strict";
import { achievementsOf, unlockedBy, ACHIEVEMENTS } from "../frontend/js/core/achievements.js";

const R = (over = {}) => ({ cats: ["soup"], minutes: 40, ingredientCount: 9, rating: null, ratingCount: 0, photo: null, ...over });
const earned = (input) => achievementsOf(input).filter((a) => a.earned).map((a) => a.id);

test("nothing is earned at the start; every achievement is listed, each once", () => {
  assert.deepEqual(earned({}), []);
  const all = achievementsOf({});
  assert.equal(all.length, ACHIEVEMENTS.length);
  assert.equal(new Set(all.map((a) => a.id)).size, all.length);
  assert.ok(all.every((a) => a.icon && a.tone));
});

test("recipe counts: 1, 5, 10 and 25 recipes", () => {
  const many = (n) => Array.from({ length: n }, () => R());
  assert.deepEqual(earned({ recipes: many(1) }), ["first"]);
  assert.deepEqual(earned({ recipes: many(5) }), ["first", "five"]);
  assert.deepEqual(earned({ recipes: many(10) }), ["first", "five", "ten"]);
  assert.deepEqual(earned({ recipes: many(25) }), ["first", "five", "ten", "master"]);
});

test("quality, variety, speed, few ingredients, photos and followers", () => {
  assert.ok(earned({ recipes: [R({ rating: 4.6, ratingCount: 3 })] }).includes("loved"));
  assert.ok(!earned({ recipes: [R({ rating: 5, ratingCount: 2 })] }).includes("loved"), "needs 3 ratings");
  assert.ok(earned({ recipes: [R({ ratingCount: 6 }), R({ ratingCount: 4 })] }).includes("popular"));
  assert.ok(earned({ recipes: ["soup", "dessert", "drinks", "snacks", "lunch"].map((c) => R({ cats: [c] })) }).includes("variety"));
  assert.ok(earned({ recipes: [R({ minutes: 10 }), R({ minutes: 15 }), R({ minutes: 5 })] }).includes("quick"));
  assert.ok(!earned({ recipes: [R({ minutes: 10 }), R({ minutes: 16 }), R({ minutes: 5 })] }).includes("quick"));
  assert.ok(earned({ recipes: [R({ ingredientCount: 6 }), R({ ingredientCount: 2 }), R({ ingredientCount: 1 })] }).includes("few"));
  assert.ok(earned({ recipes: [R({ photo: "/a" }), R({ photo: "/b" }), R({ photo: "/c" })] }).includes("photo"));
  assert.deepEqual(earned({ followers: 1 }), ["follower"]);
  assert.deepEqual(earned({ followers: 10 }), ["follower", "star"]);
});

test("a new recipe reports only the achievements it unlocks", () => {
  assert.deepEqual(unlockedBy([], R()).map((a) => a.id), ["first"]);
  const four = Array.from({ length: 4 }, () => R());
  assert.deepEqual(unlockedBy(four, R()).map((a) => a.id), ["five"]);
  assert.deepEqual(unlockedBy(four.concat(R()), R()), [], "nothing new");
});
