// /api/saved/:recipeId — save and un-save a recipe for the signed-in person.
import { json, fail } from "./http.js";
import { currentUser } from "./auth.js";

export async function saveRecipe(request, env, id) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  if (request.method === "DELETE") {
    await env.DB.prepare("DELETE FROM saved_recipes WHERE user_id = ? AND recipe_id = ?").bind(user.id, id).run();
    return json(null, 204);
  }
  if (!(await env.DB.prepare("SELECT 1 AS x FROM recipes WHERE id = ?").bind(id).first())) return fail(404, "not_found", "No such recipe");
  await env.DB.prepare("INSERT OR IGNORE INTO saved_recipes (user_id, recipe_id) VALUES (?, ?)").bind(user.id, id).run();
  return json(null, 204);
}
