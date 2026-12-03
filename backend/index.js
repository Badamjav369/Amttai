// The Worker: every /api/* request comes here first (wrangler.jsonc: assets.run_worker_first); every other URL is
// a file from frontend/ (and any page URL gets index.html). Routes are checked in order; anything else is a JSON 404.
import { fail, methodNotAllowed } from "./http.js";
import { getMe, register, login, logout, google } from "./auth.js";
import { forgot, reset, verify, resend } from "./recovery.js";
import { saveRecipe } from "./saved.js";
import { updateProfile, changePassword, setPicture, removePicture, deleteAccount } from "./profile.js";
import { listRecipes, getRecipe, createRecipe, updateRecipe, deleteRecipe } from "./recipes.js";
import { rate, report } from "./feedback.js";
import { createOrder, payOrder, qpayCallback } from "./orders.js";
import { getPerson, follow, listFollowing, topCooks } from "./people.js";
import { MEDIA_PREFIX, serveMedia } from "./media.js";

const RECIPE_ID = /^[a-z0-9-]{3,80}$/;

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");

  if (path.startsWith(MEDIA_PREFIX)) return serveMedia(request, env, decodeURIComponent(path.slice(MEDIA_PREFIX.length)));
  if (!env.DB) return fail(503, "db_missing", "The database is not connected");

  // a form from another site cannot act for a signed-in person (the cookie is also SameSite=Lax)
  const origin = request.headers.get("origin");
  if (!["GET", "HEAD"].includes(request.method) && origin && origin !== url.origin) return fail(403, "bad_origin", "Request from another site");

  if (path === "/api/me") {
    if (request.method === "GET") return getMe(request, env);
    if (request.method === "PATCH") return updateProfile(request, env);
    return request.method === "DELETE" ? deleteAccount(request, env, ctx) : methodNotAllowed(["GET", "PATCH", "DELETE"]);
  }
  if (path === "/api/me/password") return request.method === "POST" ? changePassword(request, env) : methodNotAllowed(["POST"]);
  if (path === "/api/me/photo" || path === "/api/me/cover") {
    const kind = path.slice("/api/me/".length);
    if (request.method === "PUT") return setPicture(request, env, ctx, kind);
    return request.method === "DELETE" ? removePicture(request, env, ctx, kind) : methodNotAllowed(["PUT", "DELETE"]);
  }
  const auth = { "/api/auth/register": register, "/api/auth/login": login, "/api/auth/google": google, "/api/auth/logout": logout,
    "/api/auth/forgot": forgot, "/api/auth/reset": reset, "/api/auth/verify": verify, "/api/auth/resend": resend }[path];
  if (auth) return request.method === "POST" ? auth(request, env, ctx) : methodNotAllowed(["POST"]);

  const saved = path.match(/^\/api\/saved\/([^/]+)$/);
  if (saved) {
    const id = decodeURIComponent(saved[1]);
    if (!RECIPE_ID.test(id)) return fail(404, "not_found", "No such recipe");
    return ["PUT", "DELETE"].includes(request.method) ? saveRecipe(request, env, id) : methodNotAllowed(["PUT", "DELETE"]);
  }

  if (path === "/api/recipes") {
    if (request.method === "GET") return listRecipes(env);
    if (request.method === "POST") return createRecipe(request, env, ctx);
    return methodNotAllowed(["GET", "POST"]);
  }

  const match = path.match(/^\/api\/recipes\/([^/]+)$/);
  if (match) {
    const id = decodeURIComponent(match[1]);
    if (!RECIPE_ID.test(id)) return fail(404, "not_found", "No such recipe");
    if (request.method === "GET") return getRecipe(request, env, id);
    if (request.method === "PUT") return updateRecipe(request, env, ctx, id);
    if (request.method === "DELETE") return deleteRecipe(request, env, ctx, id);
    return methodNotAllowed(["GET", "PUT", "DELETE"]);
  }

  const feedback = path.match(/^\/api\/recipes\/([^/]+)\/(rating|report)$/);
  if (feedback) {
    const id = decodeURIComponent(feedback[1]);
    if (!RECIPE_ID.test(id)) return fail(404, "not_found", "No such recipe");
    if (feedback[2] === "report") return request.method === "POST" ? report(request, env, id) : methodNotAllowed(["POST"]);
    return ["PUT", "DELETE"].includes(request.method) ? rate(request, env, ctx, id) : methodNotAllowed(["PUT", "DELETE"]);
  }

  if (path === "/api/cooks") return request.method === "GET" ? topCooks(env) : methodNotAllowed(["GET"]);
  const USER_ID = /^[0-9a-f-]{36}$/;
  const person = path.match(/^\/api\/people\/([^/]+)$/);
  if (person) return !USER_ID.test(person[1]) ? fail(404, "not_found", "No such person") : request.method === "GET" ? getPerson(request, env, person[1]) : methodNotAllowed(["GET"]);
  const follows = path.match(/^\/api\/follow\/([^/]+)$/);
  if (follows) return !USER_ID.test(follows[1]) ? fail(404, "not_found", "No such person") : ["PUT", "DELETE"].includes(request.method) ? follow(request, env, follows[1]) : methodNotAllowed(["PUT", "DELETE"]);
  if (path === "/api/following") return request.method === "GET" ? listFollowing(request, env) : methodNotAllowed(["GET"]);

  const order = path.match(/^\/api\/recipes\/([^/]+)\/order$/);
  if (order) {
    const id = decodeURIComponent(order[1]);
    if (!RECIPE_ID.test(id)) return fail(404, "not_found", "No such recipe");
    return request.method === "POST" ? createOrder(request, env, id) : methodNotAllowed(["POST"]);
  }
  const pay = path.match(/^\/api\/orders\/([0-9a-f-]{36})\/pay$/);
  if (pay) return request.method === "POST" ? payOrder(request, env, pay[1]) : methodNotAllowed(["POST"]);
  if (path === "/api/pay/qpay") return ["GET", "POST"].includes(request.method) ? qpayCallback(request, env) : methodNotAllowed(["GET", "POST"]);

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
