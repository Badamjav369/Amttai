// Achievements (амжилт) and rank (цол). Worked out from what is already known about a person (their recipes and
// followers), never stored. Pure, tested in tests/achievements.test.js.
//   achievement: six badges, each with five levels (bronze → silver → gold → diamond → legend): what a person is good at
//   rank: one title for the whole person, from all achievement levels added up (Lv 0–30), named after the fruits said
//     to taste best (Үр → Гүзээлзгэнэ → Интоор → Усан үзэм → Манго → Хан боргоцой). It is their photo's setting
//     everywhere, so maxing one easy badge never makes a top one: Хан боргоцой needs nearly every badge at the top.
import { tagsOf } from "../data/categories.js";

export const TIERS = ["bronze", "silver", "gold", "diamond", "legend"];
const count = (recipes, fn) => recipes.filter(fn).length;
// steps: how many it takes to reach each level
export const ACHIEVEMENTS = [
  { id: "cook", tone: "peach", steps: [1, 10, 25, 50, 100], count: (s) => s.recipes.length },
  { id: "loved", tone: "berry", steps: [5, 30, 100, 250, 600], count: (s) => s.recipes.reduce((n, r) => n + (r.ratingCount || 0), 0) },
  { id: "star", tone: "butter", steps: [3, 20, 60, 150, 300], count: (s) => s.followers },
  { id: "variety", tone: "sky", steps: [3, 6, 9, 12, 15], count: (s) => new Set(s.recipes.flatMap((r) => r.cats)).size },
  { id: "easy", tone: "sage", steps: [3, 10, 25, 50, 100], count: (s) => count(s.recipes, (r) => tagsOf(r).some((tag) => tag === "t15" || tag === "few")) },
  { id: "photo", tone: "lavender", steps: [3, 10, 25, 50, 100], count: (s) => count(s.recipes, (r) => r.photo) },
];

export const levelOf = (steps, n) => steps.filter((step) => n >= step).length;

// → every achievement with its count `n`, `level` (0 = not yet, 5 = the top), `earned` and the `next` step (null at the top).
// recipes: what the person added (as the list API gives them), followers: how many people follow them.
export const achievementsOf = ({ recipes = [], followers = 0 } = {}) =>
  ACHIEVEMENTS.map(({ count: total, ...a }) => {
    const n = total({ recipes, followers });
    const level = levelOf(a.steps, n);
    return { ...a, n, level, earned: level > 0, next: a.steps[level] ?? null };
  });

// rank: 0 (none yet) to 5, by Lv; RANK_LV[k] is the Lv rank k + 1 needs
export const RANKS = ["strawberry", "cherry", "grape", "mango", "pineapple"];
export const RANK_LV = [3, 9, 15, 21, 27];
export const rankOf = (lv) => levelOf(RANK_LV, lv);

// A person's standing, from their achievements (as achievementsOf gives them): `best` is the achievement with the
// highest level (of two at the same level, the nearer to its next one; null before the first), `lv` all levels added
// up (0–30), `rank` (0–5) from lv, `next` the Lv the next rank needs (null at the top) and `toNext` how far (0–1)
// they are from their rank to the next one (1 at the top).
const partOf = (a) => {
  if (a.next == null) return 1;
  const from = a.steps[a.level - 1] ?? 0;
  return Math.min(1, Math.max(0, (a.n - from) / (a.next - from)));
};
export function standing(list) {
  const best = list.filter((a) => a.earned).sort((x, y) => y.level - x.level || partOf(y) - partOf(x))[0] ?? null;
  const lv = list.reduce((n, a) => n + a.level, 0);
  const rank = rankOf(lv);
  const from = RANK_LV[rank - 1] ?? 0;
  const next = RANK_LV[rank] ?? null;
  return { best, lv, rank, next, toNext: next == null ? 1 : (lv - from) / (next - from) };
}

// the achievements one new recipe raises (a first level or a higher one), given the recipes the person already had
export function unlockedBy(recipes, recipe) {
  const had = Object.fromEntries(achievementsOf({ recipes }).map((a) => [a.id, a.level]));
  return achievementsOf({ recipes: [...recipes, recipe] }).filter((a) => a.level > had[a.id]);
}

// A celebration is shown once per level. The level already shown is kept on this device, per account.
const KEY = (userId) => `amttai-ach2-${userId}`;
const read = (userId) => { try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY(userId))); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; } };
const write = (userId, seen) => { try { globalThis.localStorage?.setItem(KEY(userId), JSON.stringify(seen)); } catch { /* private mode: the celebration may repeat, nothing breaks */ } };
// mark these levels as seen (the celebration was just shown, or is not needed)
export function remember(userId, list) {
  const seen = read(userId) ?? {};
  for (const a of list) if (a.level > (seen[a.id] ?? 0)) seen[a.id] = a.level;
  write(userId, seen);
}
// → the achievements raised since the last time, then marks all as seen. The first time on a device nothing counts as new.
export function takeFresh(userId, list) {
  const seen = read(userId);
  const fresh = seen ? list.filter((a) => a.level > (seen[a.id] ?? 0)) : [];
  remember(userId, list);
  return fresh;
}
