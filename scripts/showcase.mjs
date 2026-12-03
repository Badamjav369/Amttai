// Test people for looking at every rank: each one has exactly the recipes, ratings and followers that put them at one
// rank (core/achievements.js: the achievement levels added up) — mango (Lv 26), grape (20), cherry (14), strawberry (8),
// seed (2, no rank yet) and mixed (some achievements still locked). Their recipes are copies of the starter recipes
// (the same photos again and again is fine here), rated and followed by a crowd of generated "fans". Pure: gives
// data, the seed script stores it. Sign in as <key>@amttai.test with the same password as everyone else.
// owner: an existing account (npm run seed -- --owner <email>) gets the top set: every achievement at its top, the top
// rank (Хан боргоцой), more recipes than anyone so it leads "The best". tests/showcase.test.js checks the levels.

const CATS = ["breakfast", "lunch", "dinner", "soup", "baked", "fried", "boiled", "grilled", "steamed", "fast", "vegetarian", "healthy", "dessert", "snacks", "drinks"];
const FIRST = ["Болд", "Сараа", "Тэмүүжин", "Оюу", "Бат", "Энх", "Цэцэг", "Нараа", "Ганаа", "Дулма", "Пүрэв", "Золоо", "Мөнх", "Уянга", "Билгүүн", "Хулан", "Тогтох", "Алтаа", "Эрдэнэ", "Саруул", "Анар", "Батаа", "Номин", "Зоригт", "Лхагва", "Ундраа", "Баяр", "Янжин", "Ширээт", "Дэлгэр"];
export const FANS = 300;

// n recipes (easy: how many of them are 15 minutes), cats: how many different categories, raters: ratings per recipe
const SPECS = [
  { key: "mango", name: "Сарангэрэл", n: 100, easy: 50, cats: 12, raters: 3, followers: 200 },
  { key: "grape", name: "Батбаяр", n: 50, easy: 25, cats: 9, raters: 3, followers: 100 },
  { key: "cherry", name: "Энхтуяа", n: 25, easy: 10, cats: 6, raters: 2, followers: 30 },
  { key: "strawberry", name: "Төмөр", n: 10, easy: 3, cats: 3, raters: 2, followers: 10 },
  { key: "seed", name: "Мөнхзул", n: 3, easy: 0, cats: 2, raters: 1, followers: 1 },
  { key: "mixed", name: "Хосоо", n: 6, easy: 0, cats: 2, raters: 7, followers: 0 },
];
// the top set, for an account that already exists (it is not made here)
export const OWNER = { key: "owner", n: 120, easy: 120, cats: 15, raters: 6, followers: 300 };

// base: the starter recipes (db/seed/recipes.json); owner: { name } of an existing account to give the top set (its
// recipes are written by the key "owner") → { users, recipes, follows: [[followerKey, followeeKey], …] }
export function showcase(base, { owner = null } = {}) {
  const hard = base.filter((r) => r.minutes > 15 && r.ingredients.length > 6); // never counts as an "easy" recipe
  const fans = Array.from({ length: FANS }, (_, i) => ({
    key: `fan${String(i + 1).padStart(3, "0")}`,
    name: `${FIRST[i % FIRST.length]} ${Math.floor(i / FIRST.length) + 1}`,
    email: `fan${String(i + 1).padStart(3, "0")}@amttai.test`,
    createdAt: "2026-10-15T09:00:00.000Z",
    saved: [],
  }));
  const people = SPECS.map((s) => ({ key: s.key, name: s.name, email: `${s.key}@amttai.test`, createdAt: "2026-09-01T09:00:00.000Z", saved: [] }));

  const specs = owner ? [...SPECS, { ...OWNER, name: owner.name }] : SPECS;
  const recipes = [];
  specs.forEach((s, at) => {
    for (let i = 0; i < s.n; i++) {
      const easy = i < s.easy;
      const pool = easy ? base : hard;
      const b = pool[(i * 7 + at) % pool.length];
      recipes.push({
        id: `${b.id}-${s.key}-${i + 1}`,
        title: { mn: `${b.title.mn} ${i + 1}`, en: `${b.title.en} ${i + 1}` },
        author: s.key,
        tone: b.tone,
        minutes: easy ? 10 : b.minutes,
        servings: b.servings,
        kcal: b.kcal,
        createdAt: new Date(Date.parse("2026-11-15T00:00:00Z") - (at * 200 + i) * 36e5).toISOString(),
        photo: b.photo,
        cats: [CATS[i % s.cats]],
        ingredients: b.ingredients,
        steps: b.steps,
        ratings: Object.fromEntries(Array.from({ length: s.raters }, (_, k) => [fans[(at * 37 + i * s.raters + k) % FANS].key, 3 + ((i + k) % 3)])),
      });
    }
  });

  const follows = specs.flatMap((s) => fans.slice(0, s.followers).map((f) => [f.key, s.key]));
  return { users: [...people, ...fans], recipes, follows };
}
