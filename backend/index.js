// The Worker: every /api/* request comes here first (wrangler.jsonc: assets.run_worker_first); every other URL is
// a file from frontend/ (and any page URL gets index.html). Routes are checked in order; anything else is a JSON 404.
import { fail, methodNotAllowed } from "./http.js";
import { listRecipes, getRecipe, createRecipe, deleteRecipe } from "./recipes.js";
import { MEDIA_PREFIX, serveMedia } from "./media.js";

const RECIPE_ID = /^[a-z0-9-]{3,80}$/;

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");

  if (path.startsWith(MEDIA_PREFIX)) return serveMedia(request, env, decodeURIComponent(path.slice(MEDIA_PREFIX.length)));
  if (!env.DB) return fail(503, "db_missing", "The database is not connected");

  if (path === "/api/recipes") {
    if (request.method === "GET") return listRecipes(env);
    if (request.method === "POST") return createRecipe(request, env, ctx);
    return methodNotAllowed(["GET", "POST"]);
  }

  const match = path.match(/^\/api\/recipes\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (!RECIPE_ID.test(id)) return fail(404, "not_found", "No such recipe");
    if (request.method === "GET") return getRecipe(env, id);
    if (request.method === "DELETE") return deleteRecipe(request, env, ctx, id);
    return methodNotAllowed(["GET", "DELETE"]);
  }

  return fail(404, "not_found", "No such API route");
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS ? env.ASSETS.fetch(request) : fail(404, "not_found", "Not found");
    try {
      return await route(request, env, ctx);
    } catch (err) {
      console.error(err);
      return fail(500, "server_error", "Something went wrong on the server");
    }
  },
};
