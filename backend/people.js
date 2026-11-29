// People: GET /api/people/:id (a public profile: name, photo, how many recipes and followers, their recipes),
// PUT/DELETE /api/follow/:id (follow and un-follow), GET /api/following (the people you follow, newest first).
// Never shows an email. Following needs an account; you cannot follow yourself.
import { json, fail } from "./http.js";
import { currentUser } from "./auth.js";
import { recipesBy } from "./recipes.js";
import { spend } from "./limits.js";

export async function getPerson(request, env, id) {
  const person = await env.DB.prepare(
    `SELECT u.id, u.name, u.photo, u.created_at,
       (SELECT COUNT(*) FROM recipes WHERE user_id = u.id) AS recipe_count,
       (SELECT COUNT(*) FROM follows WHERE followee_id = u.id) AS follower_count
     FROM users u WHERE u.id = ?`,
  ).bind(id).first();
  if (!person) return fail(404, "not_found", "No such person");
  const viewer = await currentUser(request, env);
  const following = viewer ? Boolean(await env.DB.prepare("SELECT 1 AS x FROM follows WHERE follower_id = ? AND followee_id = ?").bind(viewer.id, id).first()) : false;
  return json({
    person: { id: person.id, name: person.name, photo: person.photo || null, joinedAt: person.created_at, recipeCount: person.recipe_count, followerCount: person.follower_count, following },
    recipes: await recipesBy(env, id),
  });
}

export async function follow(request, env, id) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM follows WHERE follower_id = ? AND followee_id = ?").bind(user.id, id).run();
    return json(null, 204);
  }
  if (id === user.id) return fail(400, "self", "You cannot follow yourself");
  if (!(await env.DB.prepare("SELECT 1 AS x FROM users WHERE id = ?").bind(id).first())) return fail(404, "not_found", "No such person");
  const slow = await spend(env, [[`follow:user:${user.id}`, 200, 3600]]);
  if (slow) return slow;
  await env.DB.prepare("INSERT OR IGNORE INTO follows (follower_id, followee_id) VALUES (?, ?)").bind(user.id, id).run();
  return json(null, 204);
}

export async function listFollowing(request, env) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.name, u.photo, (SELECT COUNT(*) FROM recipes WHERE user_id = u.id) AS recipe_count
     FROM follows f JOIN users u ON u.id = f.followee_id WHERE f.follower_id = ? ORDER BY f.created_at DESC, f.rowid DESC`,
  ).bind(user.id).all();
  return json({ people: results.map((p) => ({ id: p.id, name: p.name, photo: p.photo || null, recipeCount: p.recipe_count })) });
}
