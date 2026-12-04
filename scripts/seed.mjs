// Test data, put into the database like anything a person adds: people (with a password), recipes with their photos
// (the photos go to the photo store, the recipe keeps the /api/media/… address), ratings and saved lists.
//   npm run seed      → the local database (.data/dev.sqlite) and photo folder (.data/media)
// `npm run dev` does the same by itself when the database has no recipes yet.
// The data is in db/seed/: users.json (everyone signs in with its "password"), recipes.json, photos/.
// Running it again replaces what an earlier run made (people by email, recipes by id, and any test account left from an
// older run: emails at amttai.test); accounts and recipes of real people are left alone — only their
// ratings and saves of the test recipes go with those recipes.
//   npm run seed -- --owner <email>   that existing account also gets first place (scripts/showcase.mjs OWNER:
//                                     Хан боргоцой, the most followers); its password and own recipes stay as they are
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { hashPassword } from "../backend/auth.js";
import { newMediaKey, MEDIA_PREFIX } from "../backend/media.js";
import { openD1, openR2 } from "./local-bindings.mjs";
import { showcase } from "./showcase.mjs";

const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const load = async (name) => JSON.parse(await readFile(here(`db/seed/${name}`), "utf8"));
const marks = (list) => list.map(() => "?").join(", ");
const TYPES = { ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png" };

// test accounts end in this
const TEST_EMAILS = "email LIKE '%@amttai.test'";

// env: { DB, MEDIA }. Without MEDIA the recipes are added without photos. owner: the email of an existing account to
// give the top set (nothing happens for it if there is no such account).
export async function seed(env, { owner = null } = {}) {
  const db = env.DB;
  const starter = await load("users.json");
  const password = starter.password;
  const base = await load("recipes.json");
  const top = owner ? await db.prepare("SELECT id, name FROM users WHERE email = ?").bind(owner.trim().toLowerCase()).first() : null;
  const extra = showcase(base, { owner: top }); // test people for every rank, their recipes, ratings and followers
  const users = [...starter.users, ...extra.users];
  const recipes = [...base, ...extra.recipes];
  const ids = recipes.map((r) => r.id);
  const emails = users.map((u) => u.email);

  // 1. clear an earlier run: its recipes, the recipes of every test account (and the owner's test recipes, which an
  // older run may have made more of), then the test accounts
  const mine = `id IN (${marks(ids)}) OR user_id IN (SELECT id FROM users WHERE ${TEST_EMAILS}) OR id GLOB '*-owner-[0-9]*'`;
  if (env.MEDIA) {
    const old = await db.prepare(`SELECT media_key FROM recipes WHERE (${mine}) AND media_key IS NOT NULL`).bind(...ids).all();
    await Promise.all(old.results.map((r) => env.MEDIA.delete(r.media_key)));
  }
  await db.batch([db.prepare(`DELETE FROM recipes WHERE ${mine}`).bind(...ids), db.prepare(`DELETE FROM users WHERE email IN (${marks(emails)}) OR ${TEST_EMAILS}`).bind(...emails)]);

  // 2. people
  const hash = await hashPassword(password);
  const userId = Object.fromEntries(users.map((u) => [u.key, crypto.randomUUID()]));
  if (top) userId.owner = top.id;
  await db.batch(
    users.map((u) =>
      db.prepare("INSERT INTO users (id, name, email, password_hash, created_at, email_verified_at) VALUES (?, ?, ?, ?, ?, ?)").bind(userId[u.key], u.name, u.email, hash, u.createdAt, u.createdAt),
    ),
  );

  // 3. recipes: photo into the photo store first, then the rows that hang on the recipe
  let ratings = 0;
  for (const r of recipes) {
    let key = null;
    if (env.MEDIA && r.photo) {
      key = newMediaKey(r.id);
      const bytes = await readFile(here(`db/seed/photos/${r.photo}`));
      const type = TYPES[r.photo.slice(r.photo.lastIndexOf("."))] ?? "image/webp";
      await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
    }
    const author = r.author === "owner" ? top : users.find((u) => u.key === r.author);
    await db.batch([
      db
        .prepare("INSERT INTO recipes (id, user_id, author, title_mn, title_en, about_mn, about_en, tone, minutes, servings, kcal, photo, media_key, created_at, promo, promo_until) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(r.id, userId[r.author], author.name, r.title.mn, r.title.en, r.about?.mn ?? null, r.about?.en ?? null, r.tone, r.minutes, r.servings, r.kcal, key ? MEDIA_PREFIX + key : null, key, r.createdAt, r.promo ?? null, r.promo ? new Date(Date.now() + 30 * 864e5).toISOString() : null), // promo: test data for the paid places (30 days)
      ...r.cats.map((c, n) => db.prepare("INSERT INTO recipe_categories (recipe_id, category_id, position) VALUES (?, ?, ?)").bind(r.id, c, n)),
      ...r.ingredients.map(([amount, unit, mn, en], n) =>
        db.prepare("INSERT INTO ingredients (recipe_id, position, amount, unit, name_mn, name_en) VALUES (?, ?, ?, ?, ?, ?)").bind(r.id, n, amount, unit, mn, en),
      ),
      ...r.steps.map(([mn, en], n) => db.prepare("INSERT INTO steps (recipe_id, position, text_mn, text_en) VALUES (?, ?, ?, ?)").bind(r.id, n, mn, en)),
      // recipes.rating and rating_count follow by themselves (triggers)
      ...Object.entries(r.ratings).map(([who, stars]) =>
        db.prepare("INSERT INTO ratings (user_id, recipe_id, stars, created_at) VALUES (?, ?, ?, ?)").bind(userId[who], r.id, stars, r.createdAt),
      ),
    ]);
    ratings += Object.keys(r.ratings).length;
  }

  // 4. saved lists: the first in a list was saved last
  const noon = Date.parse("2026-11-27T12:00:00Z");
  const saved = users.flatMap((u) =>
    u.saved.map((id, n) => db.prepare("INSERT INTO saved_recipes (user_id, recipe_id, created_at) VALUES (?, ?, ?)").bind(userId[u.key], id, new Date(noon - n * 3_600_000).toISOString())),
  );
  await db.batch(saved);

  // 5. followers
  const follows = extra.follows.map(([who, whom]) => db.prepare("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)").bind(userId[who], userId[whom], "2026-11-20T10:00:00.000Z"));
  for (let i = 0; i < follows.length; i += 200) await db.batch(follows.slice(i, i + 200));

  return { users: users.length, recipes: recipes.length, ratings, saved: saved.length, follows: follows.length, password, owner: top?.name ?? null };
}

// node scripts/seed.mjs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = { DB: openD1(here(".data/dev.sqlite"), here("db/migrations")), MEDIA: openR2(here(".data/media")) };
  const at = process.argv.indexOf("--owner");
  const owner = at > 0 ? process.argv[at + 1] : null;
  const r = await seed(env, { owner });
  console.log(`Test data: ${r.recipes} recipes, ${r.users} people, ${r.ratings} ratings, ${r.saved} saved, ${r.follows} follows.`);
  console.log("For every rank: pineapple@ (pineapple2–4@), mango@, grape@, cherry@, strawberry@, seed@ and mixed@amttai.test.");
  if (owner) console.log(r.owner ? `${r.owner} (${owner}) has first place: Хан боргоцой, the most followers.` : `No account with the email ${owner}.`);
  console.log(`Sign in as <name>@amttai.test (db/seed/users.json) with the password ${r.password}`);
}
