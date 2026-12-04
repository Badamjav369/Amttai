// /api/recipes — the list, one recipe, adding one (with a photo), changing and deleting your own.
// D1 holds the recipe (recipes, recipe_categories, ingredients, steps); R2 holds the photo bytes; D1 stores only the photo's key.
import { validateRecipe, LIMITS } from "../frontend/js/core/recipe-rules.js";
import { toneOf } from "../frontend/js/data/categories.js";
import { json, fail } from "./http.js";
import { newRecipeId } from "./slug.js";
import { MEDIA_PREFIX, newMediaKey, sniffImage } from "./media.js";
import { currentUser } from "./auth.js";
import { reviewsOf, reviewPhotoKeys } from "./feedback.js";
import { achievementsOf, standing } from "../frontend/js/core/achievements.js";
import { translateRecipe } from "./translate.js";
import { spend } from "./limits.js";

// how many recipes one person can add and save changes to, so nobody fills the database or the photo store
const ADD_LIMITS = (id) => [[`recipe-add:hour:${id}`, 10, 3600], [`recipe-add:day:${id}`, 30, 86400]];
const EDIT_LIMITS = (id) => [[`recipe-edit:hour:${id}`, 60, 3600]];

const COLUMNS = "id, title_mn, title_en, author, tone, minutes, servings, kcal, rating, rating_count, photo, promo, promo_until, created_at, (SELECT photo FROM users WHERE users.id = recipes.user_id) AS author_photo, user_id AS author_id";
const LIST_LIMIT = 500;
const NEWEST = "(SELECT id FROM recipes ORDER BY created_at DESC LIMIT ?)";

// rows of a child table → { recipe_id: [rows, in order] }
const byRecipe = (rows) => {
  const map = new Map();
  for (const row of rows) map.set(row.recipe_id, [...(map.get(row.recipe_id) ?? []), row]);
  return map;
};

// a recipe row and the rows that hang on it → what the browser gets (never the owner hash or the R2 key)
export function toRecipe(row, { cats, ingredients, steps = null }) {
  const recipe = {
    id: row.id,
    title: { mn: row.title_mn, en: row.title_en },
    author: row.author || null,
    authorId: row.author_id || null, // links to the owner's public page
    authorPhoto: row.author_photo || null, // the owner's profile photo (shown on a VIP card)
    tone: row.tone,
    minutes: row.minutes,
    servings: row.servings,
    kcal: row.kcal,
    ingredientCount: ingredients.length,
    cats: cats.map((c) => c.category_id),
    rating: row.rating,
    ratingCount: row.rating_count,
    promo: row.promo && row.promo_until > new Date().toISOString() ? row.promo : null, // paid placement still running
    photo: row.photo || null,
    createdAt: row.created_at,
  };
  if (steps) {
    recipe.about = row.about_mn ? { mn: row.about_mn, en: row.about_en } : null; // the cook's short word about the dish, or null
    // section: the subtitle a row sits under ("Filling"), only on rows that have one
    const section = (r) => (r.section_mn ? { section: { mn: r.section_mn, en: r.section_en } } : {});
    recipe.ingredients = ingredients.map((i) => ({ amount: i.amount, unit: i.unit, name: { mn: i.name_mn, en: i.name_en }, ...section(i) }));
    recipe.steps = steps.map((s) => ({ mn: s.text_mn, en: s.text_en, ...section(s) }));
  } else {
    // the list has no ingredients, only their names as one string, so the search box can find "egg" or "өндөг"
    recipe.keywords = [...new Set(ingredients.flatMap((i) => [i.name_mn, i.name_en]))].join(" · ").toLowerCase();
  }
  return recipe;
}

export async function listRecipes(env) {
  const [recipes, cats, ingredients, followers] = await env.DB.batch([
    env.DB.prepare(`SELECT ${COLUMNS} FROM recipes ORDER BY created_at DESC LIMIT ?`).bind(LIST_LIMIT),
    env.DB.prepare(`SELECT recipe_id, category_id FROM recipe_categories WHERE recipe_id IN ${NEWEST} ORDER BY recipe_id, position`).bind(LIST_LIMIT),
    env.DB.prepare(`SELECT recipe_id, name_mn, name_en FROM ingredients WHERE recipe_id IN ${NEWEST} ORDER BY recipe_id, position`).bind(LIST_LIMIT),
    env.DB.prepare("SELECT followee_id, COUNT(*) AS n FROM follows GROUP BY followee_id"),
  ]);
  const c = byRecipe(cats.results);
  const i = byRecipe(ingredients.results);
  const list = recipes.results.map((r) => toRecipe(r, { cats: c.get(r.id) ?? [], ingredients: i.get(r.id) ?? [] }));
  return json({ recipes: withAuthorRank(list, new Map(followers.results.map((f) => [f.followee_id, f.n]))) });
}

// each recipe gets authorRank: its author's rank 0–5 (worked out like on their page, from their
// recipes in the list and their followers), or null; a card shows it small, so a good cook's recipes are easy to trust
export function withAuthorRank(list, followers) {
  const byAuthor = new Map();
  for (const r of list) if (r.authorId) byAuthor.set(r.authorId, [...(byAuthor.get(r.authorId) ?? []), r]);
  const rank = new Map();
  for (const [id, recipes] of byAuthor) {
    rank.set(id, standing(achievementsOf({ recipes, followers: followers.get(id) ?? 0 })).rank);
  }
  return list.map((r) => ({ ...r, authorRank: r.author && r.authorId ? rank.get(r.authorId) ?? null : null }));
}

// the recipes one person added, newest first (their public page)
export async function recipesBy(env, userId) {
  const mine = "(SELECT id FROM recipes WHERE user_id = ? ORDER BY created_at DESC LIMIT ?)";
  const [recipes, cats, ingredients] = await env.DB.batch([
    env.DB.prepare(`SELECT ${COLUMNS} FROM recipes WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`).bind(userId, LIST_LIMIT),
    env.DB.prepare(`SELECT recipe_id, category_id FROM recipe_categories WHERE recipe_id IN ${mine} ORDER BY recipe_id, position`).bind(userId, LIST_LIMIT),
    env.DB.prepare(`SELECT recipe_id, name_mn, name_en FROM ingredients WHERE recipe_id IN ${mine} ORDER BY recipe_id, position`).bind(userId, LIST_LIMIT),
  ]);
  const c = byRecipe(cats.results);
  const i = byRecipe(ingredients.results);
  return recipes.results.map((r) => toRecipe(r, { cats: c.get(r.id) ?? [], ingredients: i.get(r.id) ?? [] }));
}

// one recipe with everything it holds, or null
async function loadRecipe(env, id) {
  const [recipe, cats, ingredients, steps] = await env.DB.batch([
    env.DB.prepare(`SELECT ${COLUMNS}, about_mn, about_en FROM recipes WHERE id = ?`).bind(id),
    env.DB.prepare("SELECT category_id FROM recipe_categories WHERE recipe_id = ? ORDER BY position").bind(id),
    env.DB.prepare("SELECT amount, unit, name_mn, name_en, section_mn, section_en FROM ingredients WHERE recipe_id = ? ORDER BY position").bind(id),
    env.DB.prepare("SELECT text_mn, text_en, section_mn, section_en FROM steps WHERE recipe_id = ? ORDER BY position").bind(id),
  ]);
  const row = recipe.results[0];
  return row ? toRecipe(row, { cats: cats.results, ingredients: ingredients.results, steps: steps.results }) : null;
}

// (for a signed-in person it also says what they rated it: myRating, 1–5 or null, and their review: myReview;
// reviews: what people wrote or photographed, newest first)
export async function getRecipe(request, env, id) {
  const recipe = await loadRecipe(env, id);
  if (!recipe) return fail(404, "not_found", "No such recipe");
  const user = await currentUser(request, env);
  const mine = user ? await env.DB.prepare("SELECT stars, comment, photo FROM ratings WHERE user_id = ? AND recipe_id = ?").bind(user.id, id).first() : null;
  recipe.myRating = mine?.stars ?? null;
  recipe.myReview = mine ? { stars: mine.stars, comment: mine.comment ?? null, photo: mine.photo ?? null } : null;
  recipe.reviews = await reviewsOf(env, id);
  return json({ recipe });
}

// the form both adding and editing send: multipart with "data" (the recipe as JSON), "photo" (an optional image) and,
// when editing, "removePhoto" = "1". Gives { r, bytes, contentType, remove } or { error: Response }.
async function readRecipeForm(request, env) {
  const type = request.headers.get("content-type") || "";
  if (!type.startsWith("multipart/form-data")) return { error: fail(415, "unsupported_type", "Send the recipe as multipart/form-data") };
  const length = Number(request.headers.get("content-length") || 0);
  if (length > LIMITS.photoBytes + 256 * 1024) return { error: fail(413, "too_large", "The photo is larger than 5 MB") };

  let form;
  try {
    form = await request.formData();
  } catch {
    return { error: fail(400, "bad_form", "Could not read the form") };
  }
  let input;
  try {
    input = JSON.parse(String(form.get("data") ?? ""));
  } catch {
    return { error: fail(400, "bad_json", "The recipe data is not valid JSON") };
  }
  const checked = validateRecipe(input);
  if (!checked.ok) return { error: fail(400, "invalid", "Some fields need fixing", { fields: checked.errors }) };

  // the photo: optional; when given it must be a real image of an accepted kind, ≤ 5 MB
  const file = form.get("photo");
  let bytes = null;
  let contentType = null;
  if (file && typeof file === "object" && file.size > 0) {
    if (file.size > LIMITS.photoBytes) return { error: fail(413, "too_large", "The photo is larger than 5 MB", { fields: { photo: "photo_size" } }) };
    bytes = await file.arrayBuffer();
    contentType = sniffImage(bytes);
    if (!contentType) return { error: fail(415, "unsupported_type", "The photo must be JPEG, PNG, WebP or AVIF", { fields: { photo: "photo_type" } }) };
    if (!env.MEDIA) return { error: fail(503, "media_missing", "Photo storage is not connected") };
  }
  return { r: checked.value, bytes, contentType, remove: form.get("removePhoto") === "1" };
}

// the rows that hang on a recipe, as statements for one batch
const partsOf = (db, id, r) => [
  ...r.cats.map((c, n) => db.prepare("INSERT INTO recipe_categories (recipe_id, category_id, position) VALUES (?, ?, ?)").bind(id, c, n)),
  ...r.ingredients.map((i, n) =>
    db.prepare("INSERT INTO ingredients (recipe_id, position, amount, unit, name_mn, name_en, section_mn, section_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, n, i.amount, i.unit, i.name, i.name, i.section ?? null, i.section ?? null),
  ),
  ...r.steps.map((s, n) => {
    const section = r.stepSections?.[n] ?? null;
    return db.prepare("INSERT INTO steps (recipe_id, position, text_mn, text_en, section_mn, section_en) VALUES (?, ?, ?, ?, ?, ?)").bind(id, n, s, s, section, section);
  }),
];

const putPhoto = async (env, id, bytes, contentType) => {
  const key = newMediaKey(id);
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" } });
  return key;
};

export async function createRecipe(request, env, ctx) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in to add a recipe");
  if (!user.email_verified_at) return fail(403, "email_unverified", "Confirm your email to add a recipe");
  const slow = await spend(env, ADD_LIMITS(user.id));
  if (slow) return slow;
  const form = await readRecipeForm(request, env);
  if (form.error) return form.error;
  const { r, bytes, contentType } = form;

  const id = newRecipeId(r.title);
  const mediaKey = bytes ? await putPhoto(env, id, bytes, contentType) : null;
  const db = env.DB;
  try {
    // the recipe and everything that hangs on it are written together, or not at all
    await db.batch([
      db
        .prepare(
          `INSERT INTO recipes (id, user_id, title_mn, title_en, about_mn, about_en, author, tone, minutes, servings, kcal, photo, media_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, user.id, r.title, r.title, r.about, r.about, user.name, toneOf(r.cats[0]), r.minutes, r.servings, r.kcal, mediaKey ? MEDIA_PREFIX + mediaKey : null, mediaKey),
      ...partsOf(db, id, r),
    ]);
    ctx.waitUntil(translateRecipe(env, id)); // the other language, after the answer
    return json({ recipe: await loadRecipe(env, id) }, 201, { location: `/api/recipes/${id}` });
  } catch (err) {
    // the row was not written: do not leave its photo behind
    if (mediaKey) ctx.waitUntil(env.MEDIA.delete(mediaKey));
    throw err;
  }
}

// PUT: the person who added the recipe sends it all again (same form as adding). Ratings and saves stay.
// The photo stays unless a new one comes (it replaces the old) or removePhoto=1.
export async function updateRecipe(request, env, ctx, id) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  const row = await env.DB.prepare("SELECT user_id, media_key FROM recipes WHERE id = ?").bind(id).first();
  if (!row) return fail(404, "not_found", "No such recipe");
  if (row.user_id !== user.id) return fail(403, "forbidden", "Only the person who added this recipe can change it");
  const slow = await spend(env, EDIT_LIMITS(user.id));
  if (slow) return slow;
  const form = await readRecipeForm(request, env);
  if (form.error) return form.error;
  const { r, bytes, contentType, remove } = form;

  const db = env.DB;
  const mediaKey = bytes ? await putPhoto(env, id, bytes, contentType) : null;
  const photo = bytes ? ", photo = ?, media_key = ?" : remove ? ", photo = NULL, media_key = NULL" : "";
  try {
    await db.batch([
      db
        .prepare(`UPDATE recipes SET title_mn = ?, title_en = ?, about_mn = ?, about_en = ?, tone = ?, minutes = ?, servings = ?, kcal = ?${photo} WHERE id = ?`)
        .bind(r.title, r.title, r.about, r.about, toneOf(r.cats[0]), r.minutes, r.servings, r.kcal, ...(bytes ? [MEDIA_PREFIX + mediaKey, mediaKey] : []), id),
      db.prepare("DELETE FROM recipe_categories WHERE recipe_id = ?").bind(id),
      db.prepare("DELETE FROM ingredients WHERE recipe_id = ?").bind(id),
      db.prepare("DELETE FROM steps WHERE recipe_id = ?").bind(id),
      ...partsOf(db, id, r),
    ]);
  } catch (err) {
    if (mediaKey) ctx.waitUntil(env.MEDIA.delete(mediaKey));
    throw err;
  }
  if ((bytes || remove) && row.media_key) ctx.waitUntil(env.MEDIA.delete(row.media_key)); // the old picture is not kept
  ctx.waitUntil(translateRecipe(env, id));
  return json({ recipe: await loadRecipe(env, id) });
}

// DELETE: only the account that added the recipe
export async function deleteRecipe(request, env, ctx, id) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  const reviewPhotos = await reviewPhotoKeys(env, "recipe_id", id); // read before the rows go with the recipe
  const gone = await env.DB.prepare("DELETE FROM recipes WHERE id = ? AND user_id = ? RETURNING media_key").bind(id, user.id).first();
  if (!gone) {
    const exists = await env.DB.prepare("SELECT 1 AS x FROM recipes WHERE id = ?").bind(id).first();
    return exists ? fail(403, "forbidden", "Only the person who added this recipe can delete it") : fail(404, "not_found", "No such recipe");
  }
  for (const key of [gone.media_key, ...reviewPhotos]) if (key && env.MEDIA) ctx.waitUntil(env.MEDIA.delete(key));
  return new Response(null, { status: 204 });
}
