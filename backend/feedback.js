// What people say about a recipe that is not theirs: stars, and a report.
//   PUT /api/recipes/:id/rating  { stars: 1–5 }   rate (again = change); DELETE takes the rating back
//   POST /api/recipes/:id/report { reason, note }  tell the team something is wrong with it (one per person per recipe)
// Both need an account. recipes.rating / rating_count follow the ratings table through triggers (migration 0001).
import { json, fail } from "./http.js";
import { body, badBody, currentUser } from "./auth.js";
import { spend } from "./limits.js";

export const REASONS = ["spam", "offensive", "wrong", "copied", "other"];
const NOTE_MAX = 300;

// the signed-in person and someone else's recipe, or the answer to send instead
async function target(request, env, id) {
  const user = await currentUser(request, env);
  if (!user) return { error: fail(401, "unauthorized", "Sign in first") };
  const recipe = await env.DB.prepare("SELECT user_id FROM recipes WHERE id = ?").bind(id).first();
  if (!recipe) return { error: fail(404, "not_found", "No such recipe") };
  return { user, own: recipe.user_id === user.id };
}

const summary = async (env, id, mine) => {
  const row = await env.DB.prepare("SELECT rating, rating_count FROM recipes WHERE id = ?").bind(id).first();
  return json({ rating: row.rating, ratingCount: row.rating_count, myRating: mine });
};

export async function rate(request, env, id) {
  const { user, own, error } = await target(request, env, id);
  if (error) return error;
  if (own) return fail(403, "own_recipe", "You cannot rate your own recipe");
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM ratings WHERE user_id = ? AND recipe_id = ?").bind(user.id, id).run();
    return summary(env, id, null);
  }
  const input = await body(request);
  if (!input) return badBody();
  const stars = input.stars;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return fail(400, "invalid", "Stars are a whole number from 1 to 5", { fields: { stars: "range" } });
  await env.DB.prepare("INSERT INTO ratings (user_id, recipe_id, stars) VALUES (?, ?, ?) ON CONFLICT (user_id, recipe_id) DO UPDATE SET stars = excluded.stars").bind(user.id, id, stars).run();
  return summary(env, id, stars);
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
