// Test people for looking at every rank and every achievement level, with as few recipes as the rules allow. Each one
// has exactly the recipes, ratings and followers that put them at one rank (core/achievements.js: the achievement
// levels added up):
//   pineapple…pineapple4  Хан боргоцой (Lv 27). The best three get the champion's seal (core/podium.js) in place of
//                         their frame, so there is one more (two more without an owner) to show the plain frame too.
//                         27 is the least Хан боргоцой takes: 50 recipes each.
//   mango (Lv 21) · grape (15) · cherry (12) · strawberry (7) · seed (2, no rank yet) · mixed (some still locked)
// Between them every achievement shows every level it can without piling up recipes (1–5 for followers, ratings and
// categories; 1, 2, 4 for the three that count recipes). Their recipes are copies of the starter recipes (the same
// photos again and again is fine here), rated and followed by a crowd of generated "fans". Pure: gives data, the seed
// script stores it. Sign in as <key>@amttai.test with the same password as everyone else.
// owner: an existing account (npm run seed -- --owner <email>) gets Хан боргоцой with the most followers, so it leads
// "The best". tests/showcase.test.js checks the levels.

const CATS = ["breakfast", "lunch", "dinner", "soup", "baked", "fried", "boiled", "grilled", "steamed", "fast", "vegetarian", "healthy", "dessert", "snacks", "drinks"];
const FIRST = ["Болд", "Сараа", "Тэмүүжин", "Оюу", "Бат", "Энх", "Цэцэг", "Нараа", "Ганаа", "Дулма", "Пүрэв", "Золоо", "Мөнх", "Уянга", "Билгүүн", "Хулан", "Тогтох", "Алтаа", "Эрдэнэ", "Саруул", "Анар", "Батаа", "Номин", "Зоригт", "Лхагва", "Ундраа", "Баяр", "Янжин", "Ширээт", "Дэлгэр"];
export const FANS = 340;

// n recipes (easy: how many of them take 15 minutes), cats: how many different categories between them, raters:
// ratings per recipe, followers. "The best" goes by Lv, then followers: the pineapples are told apart by followers.
const PINE = { n: 50, easy: 50, cats: 15, raters: 12, followers: 300 };
const PINES = [
  { ...PINE, key: "pineapple", name: "Ариунаа", followers: 330 },
  { ...PINE, key: "pineapple2", name: "Билэгт", followers: 320 },
  { ...PINE, key: "pineapple3", name: "Цэлмэг", followers: 310 },
  { ...PINE, key: "pineapple4", name: "Даваа", followers: 300 },
];
const SPECS = [
  { key: "mango", name: "Сарангэрэл", n: 10, easy: 10, cats: 15, raters: 60, followers: 300 },
  { key: "grape", name: "Батбаяр", n: 3, easy: 3, cats: 12, raters: 84, followers: 150 },
  { key: "cherry", name: "Энхтуяа", n: 3, easy: 3, cats: 9, raters: 34, followers: 60 },
  { key: "strawberry", name: "Төмөр", n: 3, easy: 3, cats: 3, raters: 2, followers: 20 },
  { key: "seed", name: "Мөнхзул", n: 2, easy: 0, cats: 2, raters: 1, followers: 3 },
  { key: "mixed", name: "Хосоо", n: 6, easy: 0, cats: 6, raters: 7, followers: 0 },
];
// for an account that already exists (it is not made here): first place
export const OWNER = { ...PINE, key: "owner", followers: FANS };

// base: the starter recipes (db/seed/recipes.json); owner: { name } of an existing account to give first place (its
// recipes are written by the key "owner"; then three pineapples are enough) → { users, recipes, follows: [[followerKey, followeeKey], …] }
export function showcase(base, { owner = null } = {}) {
  const hard = base.filter((r) => r.minutes > 15 && r.ingredients.length > 6); // never counts as an "easy" recipe
  const fans = Array.from({ length: FANS }, (_, i) => ({
    key: `fan${String(i + 1).padStart(3, "0")}`,
    name: `${FIRST[i % FIRST.length]} ${Math.floor(i / FIRST.length) + 1}`,
    email: `fan${String(i + 1).padStart(3, "0")}@amttai.test`,
    createdAt: "2026-10-15T09:00:00.000Z",
    saved: [],
  }));
  const made = [...(owner ? PINES.slice(0, 3) : PINES), ...SPECS];
  const people = made.map((s) => ({ key: s.key, name: s.name, email: `${s.key}@amttai.test`, createdAt: "2026-09-01T09:00:00.000Z", saved: [] }));

  const specs = owner ? [...made, { ...OWNER, name: owner.name }] : made;
  const recipes = [];
  specs.forEach((s, at) => {
    const per = Math.min(5, Math.ceil(s.cats / s.n)); // categories on one recipe, so a few recipes can cover many
    for (let i = 0; i < s.n; i++) {
      const easy = i < s.easy;
      const pool = easy ? base : hard;
      const b = pool[(i * 7 + at) % pool.length];
      recipes.push({
        id: `${b.id}-${s.key}-${i + 1}`,
        title: { mn: `${b.title.mn} ${i + 1}`, en: `${b.title.en} ${i + 1}` },
        about: b.about,
        author: s.key,
        tone: b.tone,
        minutes: easy ? 10 : b.minutes,
        servings: b.servings,
        kcal: b.kcal,
        createdAt: new Date(Date.parse("2026-11-15T00:00:00Z") - (at * 200 + i) * 36e5).toISOString(),
        photo: b.photo,
        cats: [...new Set(Array.from({ length: per }, (_, j) => CATS[(i * per + j) % s.cats]))],
        ingredients: b.ingredients,
        steps: b.steps,
        ratings: Object.fromEntries(Array.from({ length: s.raters }, (_, k) => [fans[(at * 37 + i * s.raters + k) % FANS].key, 3 + ((i + k) % 3)])),
      });
    }
  });

  const follows = specs.flatMap((s) => fans.slice(0, s.followers).map((f) => [f.key, s.key]));
  return { users: [...people, ...fans], recipes, follows };
}
