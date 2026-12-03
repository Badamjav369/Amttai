// Achievements: six badges with five levels each (bronze → legend), worked out from what a person did; the rank
// (Гүзээлзгэнэ → Хан боргоцой) from all their levels added up.
import test from "node:test";
import assert from "node:assert/strict";
import { achievementsOf, unlockedBy, levelOf, standing, rankOf, ACHIEVEMENTS, TIERS, RANKS, RANK_LV, takeFresh, remember } from "../frontend/js/core/achievements.js";

const R = (over = {}) => ({ cats: ["soup"], minutes: 40, ingredientCount: 9, rating: null, ratingCount: 0, photo: null, ...over });
const many = (n, over) => Array.from({ length: n }, () => R(over));
const levels = (input) => Object.fromEntries(achievementsOf(input).map((a) => [a.id, a.level]));

test("six achievements, five levels each, steps rising", () => {
  assert.equal(ACHIEVEMENTS.length, 6);
  assert.equal(TIERS.length, 5);
  for (const a of ACHIEVEMENTS) {
    assert.equal(a.steps.length, TIERS.length, a.id);
    assert.ok(a.steps.every((s, i) => i === 0 || s > a.steps[i - 1]), `${a.id} steps rise`);
    assert.ok(a.tone && typeof a.count === "function");
  }
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, 6);
});

test("level is how many steps are reached", () => {
  assert.equal(levelOf([1, 5, 12, 25, 50], 0), 0);
  assert.equal(levelOf([1, 5, 12, 25, 50], 1), 1);
  assert.equal(levelOf([1, 5, 12, 25, 50], 11), 2);
  assert.equal(levelOf([1, 5, 12, 25, 50], 50), 5);
  assert.equal(levelOf([1, 5, 12, 25, 50], 500), 5);
});

test("nothing at the start; each achievement lists its next step", () => {
  const all = achievementsOf({});
  assert.ok(all.every((a) => a.level === 0 && !a.earned && a.next === a.steps[0]));
  const top = achievementsOf({ recipes: many(100) }).find((a) => a.id === "cook");
  assert.equal(top.level, 5);
  assert.equal(top.next, null);
});

test("cook: recipes added", () => {
  assert.equal(levels({ recipes: many(1) }).cook, 1);
  assert.equal(levels({ recipes: many(9) }).cook, 1);
  assert.equal(levels({ recipes: many(10) }).cook, 2);
  assert.equal(levels({ recipes: many(25) }).cook, 3);
  assert.equal(levels({ recipes: many(50) }).cook, 4);
});

test("loved: ratings the recipes got, in total", () => {
  assert.equal(levels({ recipes: [R({ ratingCount: 4 })] }).loved, 0);
  assert.equal(levels({ recipes: [R({ ratingCount: 3 }), R({ ratingCount: 2 })] }).loved, 1);
  assert.equal(levels({ recipes: [R({ ratingCount: 30 })] }).loved, 2);
});

test("star: followers", () => {
  assert.equal(levels({ followers: 2 }).star, 0);
  assert.equal(levels({ followers: 3 }).star, 1);
  assert.equal(levels({ followers: 20 }).star, 2);
  assert.equal(levels({ followers: 300 }).star, 5);
});

test("variety: different categories", () => {
  const cats = ["soup", "dessert", "drinks", "snacks", "lunch", "dinner"];
  assert.equal(levels({ recipes: cats.slice(0, 2).map((c) => R({ cats: [c] })) }).variety, 0);
  assert.equal(levels({ recipes: cats.slice(0, 3).map((c) => R({ cats: [c] })) }).variety, 1);
  assert.equal(levels({ recipes: cats.map((c) => R({ cats: [c] })) }).variety, 2);
});

test("easy: 15 minutes or up to 6 ingredients; photo: recipes with a photo", () => {
  assert.equal(levels({ recipes: [R({ minutes: 10 }), R({ ingredientCount: 6 }), R({ minutes: 15 })] }).easy, 1);
  assert.equal(levels({ recipes: [R({ minutes: 16 }), R({ ingredientCount: 7 }), R({ minutes: 20 })] }).easy, 0);
  assert.equal(levels({ recipes: many(3, { photo: "/a" }) }).photo, 1);
  assert.equal(levels({ recipes: many(10, { photo: "/a" }) }).photo, 2);
});

test("a new recipe reports only the achievements it raises", () => {
  assert.deepEqual(unlockedBy([], R()).map((a) => `${a.id}:${a.level}`), ["cook:1"]);
  assert.deepEqual(unlockedBy(many(9), R()).map((a) => `${a.id}:${a.level}`), ["cook:2"]);
  assert.deepEqual(unlockedBy(many(5), R()), [], "nothing new");
  assert.deepEqual(unlockedBy(many(2, { photo: "/a" }), R({ photo: "/b" })).map((a) => `${a.id}:${a.level}`), ["photo:1"]);
});

test("a celebration is shown once per level, kept on this device", () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  try {
    const one = achievementsOf({ recipes: many(1) });
    assert.deepEqual(takeFresh("u1", one), [], "first time on a device: nothing is new");
    const ten = achievementsOf({ recipes: many(10) });
    assert.deepEqual(takeFresh("u1", ten).map((a) => `${a.id}:${a.level}`), ["cook:2"]);
    assert.deepEqual(takeFresh("u1", ten), [], "only once");
    assert.deepEqual(takeFresh("u1", achievementsOf({ recipes: many(10), followers: 3 })).map((a) => a.id), ["star"]);
    remember("u2", one);
    assert.deepEqual(takeFresh("u2", one), [], "remembered levels are not new");
    assert.deepEqual(takeFresh("u3", one), [], "each account has its own list");
  } finally { delete globalThis.localStorage; }
});

test("standing: the best achievement, levels add up to Lv, Lv gives the rank, the bar shows the way to the next rank", () => {
  assert.deepEqual(standing(achievementsOf({})), { best: null, lv: 0, rank: 0, next: 3, toNext: 0 });

  const some = standing(achievementsOf({ recipes: many(10, { photo: "x.webp" }) })); // cook 2, photo 2
  assert.equal(some.best.id, "cook");
  assert.equal(some.best.level, 2);
  assert.equal(some.lv, 4);
  assert.equal(some.rank, 1);
  assert.equal(some.next, 9);
  assert.equal(some.toNext, 1 / 6); // Lv 4 of 3 → 9

  // same level: the one nearer to its next level wins
  assert.equal(standing(achievementsOf({ recipes: [R()], followers: 19 })).best.id, "star");

  const top = standing(ACHIEVEMENTS.map((a) => ({ ...a, n: a.steps[4], level: 5, earned: true, next: null })));
  assert.equal(top.lv, 30);
  assert.equal(top.rank, 5);
  assert.equal(top.next, null);
  assert.equal(top.toNext, 1);
});

test("rank: five titles by Lv; one maxed badge alone is far from the top", () => {
  assert.equal(RANKS.length, 5);
  assert.deepEqual([0, 2, 3, 8, 9, 15, 21, 26, 27, 30].map(rankOf), [0, 0, 1, 1, 2, 3, 4, 4, 5, 5]);
  assert.ok(RANK_LV.every((lv, i) => i === 0 || lv > RANK_LV[i - 1]));
  const oneBadge = standing(achievementsOf({ followers: 300 })); // star legend, nothing else
  assert.equal(oneBadge.lv, 5);
  assert.equal(oneBadge.rank, 1);
});
