// What people say about a recipe that is not theirs: a review (stars, a few words, a photo of the dish they made),
// and a report.
//   PUT /api/recipes/:id/rating   JSON { stars: 1–5, comment? } or multipart: stars, comment, photo (an image ≤ 5 MB),
//                                 removePhoto = "1". Rating again changes it (a comment left out stays as it was).
//   DELETE /api/recipes/:id/rating   takes the review back (its photo too)
//   POST /api/recipes/:id/report { reason, note }  tell the team something is wrong with it (one per person per recipe)
// Both need an account. recipes.rating / rating_count follow the ratings table through triggers (migration 0001).
import { json, fail } from "./http.js";
import { body, badBody, currentUser } from "./auth.js";
import { spend } from "./limits.js";
import { MEDIA_PREFIX, newMediaKey, sniffImage } from "./media.js";

export const REASONS = ["spam", "offensive", "wrong", "copied", "other"];
const NOTE_MAX = 300;
export const COMMENT_MAX = 500;
const PHOTO_BYTES = 5 * 1024 * 1024;

// the signed-in person and someone else's recipe, or the answer to send instead
async function target(request, env, id) {
  const user = await currentUser(request, env);
  if (!user) return { error: fail(401, "unauthorized", "Sign in first") };
  const recipe = await env.DB.prepare("SELECT user_id FROM recipes WHERE id = ?").bind(id).first();
  if (!recipe) return { error: fail(404, "not_found", "No such recipe") };
  return { user, own: recipe.user_id === user.id };
}

const reviewOf = (row) => (row ? { stars: row.stars, comment: row.comment ?? null, photo: row.photo ?? null } : null);
const summary = async (env, id, mine) => {
  const row = await env.DB.prepare("SELECT rating, rating_count FROM recipes WHERE id = ?").bind(id).first();
  return json({ rating: row.rating, ratingCount: row.rating_count, myRating: mine?.stars ?? null, myReview: reviewOf(mine) });
};

// what the person sent: JSON or a multipart form (with a photo). Gives { stars, comment, file, removePhoto } or { error }
async function readReview(request) {
  if ((request.headers.get("content-type") || "").startsWith("multipart/form-data")) {
    if (Number(request.headers.get("content-length") || 0) > PHOTO_BYTES + 64 * 1024) return { error: fail(413, "too_large", "The photo is larger than 5 MB", { fields: { photo: "photo_size" } }) };
    let form;
    try {
      form = await request.formData();
    } catch {
      return { error: fail(400, "bad_form", "Could not read the form") };
    }
    const file = form.get("photo");
    return { stars: Number(form.get("stars")), comment: form.get("comment") ?? undefined, file: file && typeof file === "object" && file.size ? file : null, removePhoto: form.get("removePhoto") === "1" };
  }
  const input = await body(request);
  if (!input) return { error: badBody() };
  return { stars: input.stars, comment: input.comment, file: null, removePhoto: input.removePhoto === true };
}

export async function rate(request, env, ctx, id) {
  const { user, own, error } = await target(request, env, id);
  if (error) return error;
  if (own) return fail(403, "own_recipe", "You cannot rate your own recipe");
  const old = await env.DB.prepare("SELECT stars, comment, photo, photo_key FROM ratings WHERE user_id = ? AND recipe_id = ?").bind(user.id, id).first();
  const dropOld = () => old?.photo_key && env.MEDIA && ctx.waitUntil(env.MEDIA.delete(old.photo_key));
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM ratings WHERE user_id = ? AND recipe_id = ?").bind(user.id, id).run();
    dropOld();
    return summary(env, id, null);
  }
  const input = await readReview(request);
  if (input.error) return input.error;
  const { stars, file, removePhoto } = input;
  const fields = {};
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) fields.stars = "range";
  let comment = old?.comment ?? null; // left out: stays as it was
  if (input.comment !== undefined && input.comment !== null) {
    if (typeof input.comment !== "string") fields.comment = "invalid";
    else if ([...input.comment.trim()].length > COMMENT_MAX) fields.comment = "too_long";
    else comment = input.comment.trim() || null;
  }
  let bytes = null;
  let contentType = null;
  if (file) {
    if (file.size > PHOTO_BYTES) return fail(413, "too_large", "The photo is larger than 5 MB", { fields: { photo: "photo_size" } });
    bytes = await file.arrayBuffer();
    contentType = sniffImage(bytes);
    if (!contentType) fields.photo = "photo_type";
  }
  if (Object.keys(fields).length) {
    if (fields.stars) return fail(400, "invalid", "Stars are a whole number from 1 to 5", { fields });
    return fail(fields.photo ? 415 : 400, fields.photo ? "unsupported_type" : "invalid", "Some fields need fixing", { fields });
  }

  let photo = removePhoto ? null : old?.photo ?? null;
  let photoKey = removePhoto ? null : old?.photo_key ?? null;
  if (bytes) {
    if (!env.MEDIA) return fail(503, "media_missing", "Photo storage is not connected");
    const slow = await spend(env, [[`review-photo:user:${user.id}`, 30, 3600]]);
    if (slow) return slow;
    photoKey = newMediaKey(user.id);
    await env.MEDIA.put(photoKey, bytes, { httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" } });
    photo = MEDIA_PREFIX + photoKey;
  }
  await env.DB.prepare(
    `INSERT INTO ratings (user_id, recipe_id, stars, comment, photo, photo_key) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (user_id, recipe_id) DO UPDATE SET stars = excluded.stars, comment = excluded.comment, photo = excluded.photo,
       photo_key = excluded.photo_key, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
  ).bind(user.id, id, stars, comment, photo, photoKey).run();
  if (old?.photo_key && old.photo_key !== photoKey) dropOld();
  return summary(env, id, { stars, comment, photo });
}

// the reviews with words or a photo, newest first (on the recipe page)
export async function reviewsOf(env, id, limit = 30) {
  const { results } = await env.DB.prepare(
    `SELECT r.user_id, r.stars, r.comment, r.photo, COALESCE(r.updated_at, r.created_at) AS at, u.name, u.photo AS avatar
     FROM ratings r JOIN users u ON u.id = r.user_id
     WHERE r.recipe_id = ? AND (r.comment IS NOT NULL OR r.photo IS NOT NULL)
     ORDER BY at DESC LIMIT ?`,
  ).bind(id, limit).all();
  return results.map((x) => ({ userId: x.user_id, name: x.name, avatar: x.avatar || null, stars: x.stars, comment: x.comment, photo: x.photo, at: x.at }));
}

// the review photos that go when a recipe or an account goes (the rows go by themselves: ON DELETE CASCADE)
export async function reviewPhotoKeys(env, column, value) {
  const { results } = await env.DB.prepare(`SELECT photo_key FROM ratings WHERE ${column} = ? AND photo_key IS NOT NULL`).bind(value).all();
  return results.map((x) => x.photo_key);
}

export async function report(request, env, id) {
  const { user, own, error } = await target(request, env, id);
  if (error) return error;
  if (own) return fail(403, "own_recipe", "This is your own recipe");
  const input = await body(request);
  if (!input) return badBody();
  const note = typeof input.note === "string" ? input.note.trim() : "";
  const fields = {
    ...(REASONS.includes(input.reason) ? {} : { reason: "invalid" }),
    ...([...note].length > NOTE_MAX ? { note: "too_long" } : {}),
  };
  if (Object.keys(fields).length) return fail(400, "invalid", "Some fields need fixing", { fields });
  const slow = await spend(env, [[`report:user:${user.id}`, 10, 3600]]);
  if (slow) return slow;
  // a second report of the same recipe by the same person changes the first (reason, note), it does not pile up
  await env.DB.prepare("INSERT INTO reports (recipe_id, user_id, reason, note) VALUES (?, ?, ?, ?) ON CONFLICT (recipe_id, user_id) DO UPDATE SET reason = excluded.reason, note = excluded.note").bind(id, user.id, input.reason, note || null).run();
  return json({ reported: true }, 201);
}
