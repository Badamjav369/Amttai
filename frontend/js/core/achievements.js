// Achievements (амжилт): badges a person collects, worked out from what is already known about them (their recipes and
// followers), never stored. A badge is earned or still locked; nothing to climb, only to collect.
// Pure, tested in tests/achievements.test.js.
import { tagsOf } from "../data/categories.js";

const count = (recipes, fn) => recipes.filter(fn).length;
export const ACHIEVEMENTS = [
  { id: "first", icon: "utensils", tone: "peach", test: (s) => s.recipes.length >= 1 },
  { id: "five", icon: "leaf", tone: "sage", test: (s) => s.recipes.length >= 5 },
  { id: "ten", icon: "flame", tone: "berry", test: (s) => s.recipes.length >= 10 },
  { id: "master", icon: "crown", tone: "butter", test: (s) => s.recipes.length >= 25 },
  { id: "loved", icon: "star", tone: "butter", test: (s) => s.recipes.some((r) => r.rating >= 4.5 && r.ratingCount >= 3) },
  { id: "popular", icon: "heart", tone: "berry", test: (s) => s.recipes.reduce((n, r) => n + (r.ratingCount || 0), 0) >= 10 },
  { id: "variety", icon: "grid", tone: "sky", test: (s) => new Set(s.recipes.flatMap((r) => r.cats)).size >= 5 },
  { id: "quick", icon: "clock", tone: "sky", test: (s) => count(s.recipes, (r) => tagsOf(r).includes("t15")) >= 3 },
  { id: "few", icon: "sparkle", tone: "lavender", test: (s) => count(s.recipes, (r) => tagsOf(r).includes("few")) >= 3 },
  { id: "photo", icon: "image", tone: "peach", test: (s) => count(s.recipes, (r) => r.photo) >= 3 },
  { id: "follower", icon: "users", tone: "sage", test: (s) => s.followers >= 1 },
  { id: "star", icon: "sun", tone: "lavender", test: (s) => s.followers >= 10 },
];

// → every achievement with `earned` true or false, in a fixed order. recipes: what the person added (as the list API
// gives them), followers: how many people follow them.
export const achievementsOf = ({ recipes = [], followers = 0 } = {}) => ACHIEVEMENTS.map(({ test, ...a }) => ({ ...a, earned: Boolean(test({ recipes, followers })) }));

// the achievements one new recipe unlocks, given the recipes the person already had
export function unlockedBy(recipes, recipe) {
  const had = new Set(achievementsOf({ recipes }).filter((a) => a.earned).map((a) => a.id));
  return achievementsOf({ recipes: [...recipes, recipe] }).filter((a) => a.earned && !had.has(a.id));
}
