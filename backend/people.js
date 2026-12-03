// People: GET /api/people/:id (a public profile: name, photo, cover, how many recipes and followers, their recipes),
// PUT/DELETE /api/follow/:id (follow and un-follow), GET /api/following (the people you follow, newest first).
// GET /api/cooks (the best cooks: the 5 with the highest level, from their achievements; the home page).
// Never shows an email. Following needs an account; you cannot follow yourself.
import { json, fail } from "./http.js";
import { currentUser } from "./auth.js";
import { recipesBy } from "./recipes.js";
import { spend } from "./limits.js";
import { achievementsOf, standing } from "../frontend/js/core/achievements.js";

export async function getPerson(request, env, id) {
  const person = await env.DB.prepare(
    `SELECT u.id, u.name, u.photo, u.cover, u.created_at,
       (SELECT COUNT(*) FROM recipes WHERE user_id = u.id) AS recipe_count,
       (SELECT COUNT(*) FROM follows WHERE followee_id = u.id) AS follower_count
     FROM users u WHERE u.id = ?`,
  ).bind(id).first();
  if (!person) return fail(404, "not_found", "No such person");
  const viewer = await currentUser(request, env);
  const following = viewer ? Boolean(await env.DB.prepare("SELECT 1 AS x FROM follows WHERE follower_id = ? AND followee_id = ?").bind(viewer.id, id).first()) : false;
  return json({
    person: { id: person.id, name: person.name, photo: person.photo || null, cover: person.cover || null, joinedAt: person.created_at, recipeCount: person.recipe_count, followerCount: person.follower_count, following },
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
  const [{ results }, stats] = await Promise.all([
    env.DB.prepare(
      `SELECT u.id, u.name, u.photo, u.cover FROM follows f JOIN users u ON u.id = f.followee_id
       WHERE f.follower_id = ? ORDER BY f.created_at DESC, f.rowid DESC`,
    ).bind(user.id).all(),
    authorStats(env),
  ]);
  return json({ people: results.map((p) => ({ id: p.id, name: p.name, photo: p.photo || null, cover: p.cover || null, ...(stats.get(p.id) ?? EMPTY) })) });
}

// every author at once: level and rank (worked out like on their page, from their recipes and followers), how many
// recipes and followers, and the photos of their newest recipes → Map(id → { lv, rank, recipeCount, followerCount, dishes })
const DISHES = 3;
const EMPTY = { lv: 0, rank: 0, recipeCount: 0, followerCount: 0, dishes: [] };
async function authorStats(env) {
  const [recipes, cats, counts, followers] = await env.DB.batch([
    env.DB.prepare("SELECT id, user_id, minutes, rating_count, photo FROM recipes WHERE user_id IS NOT NULL AND author IS NOT NULL ORDER BY created_at DESC"),
    env.DB.prepare("SELECT rc.recipe_id, rc.category_id FROM recipe_categories rc JOIN recipes r ON r.id = rc.recipe_id WHERE r.user_id IS NOT NULL"),
    env.DB.prepare("SELECT i.recipe_id, COUNT(*) AS n FROM ingredients i JOIN recipes r ON r.id = i.recipe_id WHERE r.user_id IS NOT NULL GROUP BY i.recipe_id"),
    env.DB.prepare("SELECT followee_id, COUNT(*) AS n FROM follows GROUP BY followee_id"),
  ]);
  const catsOf = new Map();
  for (const c of cats.results) catsOf.set(c.recipe_id, [...(catsOf.get(c.recipe_id) ?? []), c.category_id]);
  const countOf = new Map(counts.results.map((c) => [c.recipe_id, c.n]));
  const followersOf = new Map(followers.results.map((f) => [f.followee_id, f.n]));
  const byAuthor = new Map();
  for (const r of recipes.results) {
    const recipe = { id: r.id, cats: catsOf.get(r.id) ?? [], minutes: r.minutes, ingredientCount: countOf.get(r.id) ?? 0, ratingCount: r.rating_count, photo: r.photo };
    byAuthor.set(r.user_id, [...(byAuthor.get(r.user_id) ?? []), recipe]);
  }
  const stats = new Map();
  for (const id of new Set([...byAuthor.keys(), ...followersOf.keys()])) {
    const list = byAuthor.get(id) ?? [];
    const followerCount = followersOf.get(id) ?? 0;
    const { lv, rank } = standing(achievementsOf({ recipes: list, followers: followerCount }));
    const dishes = list.filter((r) => r.photo).slice(0, DISHES).map((r) => ({ id: r.id, photo: r.photo }));
    stats.set(id, { lv, rank, recipeCount: list.length, followerCount, dishes });
  }
  return stats;
}

// the best cooks: the highest level (all achievement levels added up) first, then more followers, then more recipes
export const TOP_COOKS = 5;
export async function topCooks(env) {
  const [{ results: people }, stats] = await Promise.all([
    env.DB.prepare("SELECT DISTINCT u.id, u.name, u.photo FROM users u JOIN recipes r ON r.user_id = u.id WHERE r.author IS NOT NULL").all(),
    authorStats(env),
  ]);
  const cooks = people.map((p) => {
    const { lv, rank, recipeCount, followerCount } = stats.get(p.id) ?? EMPTY;
    return { id: p.id, name: p.name, photo: p.photo || null, lv, rank, recipeCount, followerCount };
  });
  cooks.sort((a, b) => b.lv - a.lv || b.followerCount - a.followerCount || b.recipeCount - a.recipeCount || a.name.localeCompare(b.name));
  return json({ cooks: cooks.slice(0, TOP_COOKS) });
}
