// /api/recipes — the list, one recipe, adding one (with a photo), and deleting your own.
// D1 holds the recipe; R2 holds the photo bytes; D1 stores only the photo's key.
import { validateRecipe, LIMITS } from "../frontend/js/core/recipe-rules.js";
import { toneOf } from "../frontend/js/data/categories.js";
import { json, fail, sha256 } from "./http.js";
import { newRecipeId } from "./slug.js";
import { MEDIA_PREFIX, newMediaKey, sniffImage } from "./media.js";

const SUMMARY = "id, title_mn, title_en, author, tone, minutes, servings, kcal, cost, cats, rating, photo, created_at, ingredients";
const LIST_LIMIT = 500;

// a row from D1 → what the browser gets (never the owner hash or the R2 key)
export function toRecipe(row, { full = false } = {}) {
  const recipe = {
    id: row.id,
    title: { mn: row.title_mn, en: row.title_en },
    author: row.author || null,
    tone: row.tone,
    minutes: row.minutes,
    servings: row.servings,
    kcal: row.kcal,
    cost: row.cost,
    cats: row.cats.split(" ").filter(Boolean),
    rating: row.rating,
    photo: row.photo || null,
    createdAt: row.created_at,
  };
  const ingredients = JSON.parse(row.ingredients);
  if (full) {
    recipe.ingredients = ingredients;
    recipe.steps = JSON.parse(row.steps);
  } else {
    // the list has no ingredients, only their names as one string, so the search box can find "egg" or "өндөг"
    recipe.keywords = [...new Set(ingredients.flatMap((i) => [i.name.mn, i.name.en]))].join(" · ").toLowerCase();
  }
  return recipe;
}

export async function listRecipes(env) {
  const { results } = await env.DB.prepare(`SELECT ${SUMMARY} FROM recipes ORDER BY created_at DESC LIMIT ?`).bind(LIST_LIMIT).all();
  return json({ recipes: results.map((r) => toRecipe(r)) });
}

export async function getRecipe(env, id) {
  const row = await env.DB.prepare("SELECT * FROM recipes WHERE id = ?").bind(id).first();
  if (!row) return fail(404, "not_found", "No such recipe");
  return json({ recipe: toRecipe(row, { full: true }) });
}

// POST multipart/form-data: "data" = the recipe as JSON, "photo" = an optional image file.
export async function createRecipe(request, env, ctx) {
  const type = request.headers.get("content-type") || "";
  if (!type.startsWith("multipart/form-data")) return fail(415, "unsupported_type", "Send the recipe as multipart/form-data");
  const length = Number(request.headers.get("content-length") || 0);
  if (length > LIMITS.photoBytes + 256 * 1024) return fail(413, "too_large", "The photo is larger than 5 MB");

  let form;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "bad_form", "Could not read the form");
  }
  let input;
  try {
    input = JSON.parse(String(form.get("data") ?? ""));
  } catch {
    return fail(400, "bad_json", "The recipe data is not valid JSON");
  }
  const checked = validateRecipe(input);
  if (!checked.ok) return fail(400, "invalid", "Some fields need fixing", { fields: checked.errors });
  const r = checked.value;

  // the photo: optional; when given it must be a real image of an accepted kind, ≤ 5 MB
  const file = form.get("photo");
  let bytes = null;
  let contentType = null;
  if (file && typeof file === "object" && file.size > 0) {
    if (file.size > LIMITS.photoBytes) return fail(413, "too_large", "The photo is larger than 5 MB", { fields: { photo: "photo_size" } });
    bytes = await file.arrayBuffer();
    contentType = sniffImage(bytes);
    if (!contentType) return fail(415, "unsupported_type", "The photo must be JPEG, PNG, WebP or AVIF", { fields: { photo: "photo_type" } });
    if (!env.MEDIA) return fail(503, "media_missing", "Photo storage is not connected");
  }

  const id = newRecipeId(r.title);
  const ownerToken = crypto.randomUUID();
  let mediaKey = null;
  if (bytes) {
    mediaKey = newMediaKey(id);
    await env.MEDIA.put(mediaKey, bytes, { httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" } });
  }

  try {
    const row = await env.DB.prepare(
      `INSERT INTO recipes (id, title_mn, title_en, author, tone, minutes, servings, kcal, cost, cats, rating, photo, media_key, ingredients, steps, owner_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?) RETURNING *`,
    )
      .bind(
        id,
        r.title,
        r.title,
        r.author || null,
        toneOf(r.cats[0]),
        r.minutes,
        r.servings,
        r.kcal,
        r.cost,
        r.cats.join(" "),
        mediaKey ? MEDIA_PREFIX + mediaKey : null,
        mediaKey,
        JSON.stringify(r.ingredients.map((i) => ({ amount: i.amount, unit: i.unit, name: { mn: i.name, en: i.name } }))),
        JSON.stringify(r.steps.map((s) => ({ mn: s, en: s }))),
        await sha256(ownerToken),
      )
      .first();
    return json({ recipe: toRecipe(row, { full: true }), ownerToken }, 201, { location: `/api/recipes/${id}` });
  } catch (err) {
    // the row was not written: do not leave its photo behind
    if (mediaKey) ctx.waitUntil(env.MEDIA.delete(mediaKey));
    throw err;
  }
}

// DELETE with the header x-owner-token: the secret this browser got when it created the recipe
export async function deleteRecipe(request, env, ctx, id) {
  const token = request.headers.get("x-owner-token") || "";
  if (!/^[0-9a-f-]{36}$/.test(token)) return fail(403, "forbidden", "Only the person who added this recipe can delete it");
  const gone = await env.DB.prepare("DELETE FROM recipes WHERE id = ? AND owner_hash = ? RETURNING media_key")
    .bind(id, await sha256(token))
    .first();
  if (!gone) {
    const exists = await env.DB.prepare("SELECT 1 AS x FROM recipes WHERE id = ?").bind(id).first();
    return exists ? fail(403, "forbidden", "Only the person who added this recipe can delete it") : fail(404, "not_found", "No such recipe");
  }
  if (gone.media_key && env.MEDIA) ctx.waitUntil(env.MEDIA.delete(gone.media_key));
  return new Response(null, { status: 204 });
}
