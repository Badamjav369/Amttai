// The Worker end to end, with the local bindings: the starter data, adding a recipe with a photo, the checks that
// must refuse bad input, and deleting with and without the owner's secret.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import worker from "../backend/index.js";
import { openD1, openR2 } from "../scripts/local-bindings.mjs";

let env;
const waits = [];
const ctx = { waitUntil: (p) => waits.push(p) };
const call = (path, init) => worker.fetch(new Request(`http://x${path}`, init), env, ctx);
// a 1×1 WebP
const WEBP = Uint8Array.from(atob("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA="), (c) => c.charCodeAt(0));
const recipe = { title: "Хонины шөл", author: "Бат", minutes: 40, servings: 4, kcal: 380, cost: "cheap", cats: ["soup", "dinner"], ingredients: [{ amount: 1, unit: "kg", name: "Хонины мах" }], steps: ["Махаа 30 минут буцалгана."] };
const form = (data, photo) => {
  const f = new FormData();
  f.set("data", JSON.stringify(data));
  if (photo) f.set("photo", photo);
  return f;
};

before(() => {
  env = { DB: openD1(":memory:", new URL("../db/migrations", import.meta.url).pathname), MEDIA: openR2(mkdtempSync(join(tmpdir(), "r2-"))) };
});

test("the list has the starter recipes, newest first, without private columns", async () => {
  const res = await call("/api/recipes");
  assert.equal(res.status, 200);
  const { recipes } = await res.json();
  assert.equal(recipes.length, 15);
  assert.equal(recipes[0].id, "egg-ramen");
  assert.deepEqual(recipes[0].title, { mn: "Өндөгтэй рамен", en: "Egg ramen" });
  assert.equal("ingredients" in recipes[0], false);
  assert.equal("owner_hash" in recipes[0] || "ownerHash" in recipes[0], false);
});

test("one recipe has its ingredients and steps; unknown ids are 404", async () => {
  const { recipe } = await (await call("/api/recipes/buuz")).json();
  assert.equal(recipe.ingredients.length, 7);
  assert.equal(recipe.steps[0].en.startsWith("Knead"), true);
  assert.equal((await call("/api/recipes/nope-nope")).status, 404);
  assert.equal((await call("/api/recipes/..%2Fx")).status, 404);
  assert.equal((await call("/api/nothing")).status, 404);
  assert.equal((await call("/api/recipes", { method: "PUT" })).status, 405);
});

test("adding: bad input is refused field by field", async () => {
  assert.equal((await call("/api/recipes", { method: "POST", body: JSON.stringify(recipe), headers: { "content-type": "application/json" } })).status, 415);
  const res = await call("/api/recipes", { method: "POST", body: form({ ...recipe, title: "", cats: [] }) });
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).error.fields, { title: "required", cats: "required" });
  const gif = new File([new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])], "x.png", { type: "image/png" });
  const bad = await call("/api/recipes", { method: "POST", body: form(recipe, gif) });
  assert.equal(bad.status, 415, "a GIF named .png is still refused");
});

test("adding with a photo, serving the photo, deleting only with the secret", async () => {
  const res = await call("/api/recipes", { method: "POST", body: form(recipe, new File([WEBP], "a.webp", { type: "image/webp" })) });
  assert.equal(res.status, 201);
  const { recipe: made, ownerToken } = await res.json();
  assert.match(made.id, /^khoniny-shul-[a-z2-9]{4}$/);
  assert.equal(made.tone, "sky", "tone comes from the first category");
  assert.deepEqual(made.ingredients[0], { amount: 1, unit: "kg", name: { mn: "Хонины мах", en: "Хонины мах" } });
  assert.match(made.photo, /^\/api\/media\/media\//);

  const list = (await (await call("/api/recipes")).json()).recipes;
  assert.equal(list[0].id, made.id, "the new recipe is first");

  const photo = await call(made.photo);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get("content-type"), "image/webp");
  assert.equal(photo.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal((await photo.arrayBuffer()).byteLength, WEBP.length);

  assert.equal((await call(`/api/recipes/${made.id}`, { method: "DELETE" })).status, 403);
  assert.equal((await call(`/api/recipes/${made.id}`, { method: "DELETE", headers: { "x-owner-token": crypto.randomUUID() } })).status, 403);
  assert.equal((await call("/api/recipes/buuz", { method: "DELETE", headers: { "x-owner-token": ownerToken } })).status, 403, "a secret only opens its own recipe");
  assert.equal((await call(`/api/recipes/${made.id}`, { method: "DELETE", headers: { "x-owner-token": ownerToken } })).status, 204);
  await Promise.all(waits);
  assert.equal((await call(`/api/recipes/${made.id}`)).status, 404);
  assert.equal((await call(made.photo)).status, 404, "the photo went with it");
});
