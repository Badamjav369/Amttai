// The Worker end to end, with the local bindings: the test data, adding a recipe with a photo (only when signed
// in), the checks that must refuse bad input, and deleting (only your own).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { newEnv, browser, waits } from "./helpers.js";
import { seed } from "../scripts/seed.mjs";

const SEED = JSON.parse(readFileSync(new URL("../db/seed/recipes.json", import.meta.url), "utf8"));

let env;
let anon;
let bat;
let sarnai;
// a 1×1 WebP
const WEBP = Uint8Array.from(atob("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA="), (c) => c.charCodeAt(0));
const recipe = { title: "Хонины шөл", minutes: 40, servings: 4, kcal: 380, cats: ["soup", "dinner"], ingredients: [{ amount: 1, unit: "kg", name: "Хонины мах" }], steps: ["Махаа 30 минут буцалгана."] };
const form = (data, photo) => {
  const f = new FormData();
  f.set("data", JSON.stringify(data));
  if (photo) f.set("photo", photo);
  return f;
};

before(async () => {
  env = newEnv();
  await seed(env);
  anon = browser(env);
  bat = browser(env);
  sarnai = browser(env);
  await bat.signUp("Бат", "bat@example.com");
  await sarnai.signUp("Сарнай", "sarnai@example.com");
});

test("the list has the test recipes, newest first, without private columns", async () => {
  const res = await anon.call("/api/recipes");
  assert.equal(res.status, 200);
  const { recipes } = await res.json();
  assert.ok(SEED.every((s) => recipes.some((r) => r.id === s.id)), "every starter recipe is listed");
  assert.equal(recipes[0].id, SEED[0].id);
  assert.deepEqual(recipes.map((r) => r.createdAt), recipes.map((r) => r.createdAt).sort().reverse());
  const ramen = recipes.find((r) => r.id === "egg-ramen");
  assert.deepEqual(ramen.title, { mn: "Өндөгтэй рамен", en: "Egg ramen" });
  assert.equal(ramen.ingredientCount, 7);
  assert.ok(ramen.author && ramen.rating > 0, "made by a test person, rated by others");
  assert.match(ramen.photo, /^\/api\/media\/media\/egg-ramen\//, "the photo is in the photo store");
  assert.equal((await anon.call(ramen.photo)).status, 200);
  assert.equal("ingredients" in recipes[0], false);
  assert.equal("user_id" in recipes[0] || "userId" in recipes[0], false);
});

test("one recipe has its ingredients and steps; unknown ids are 404", async () => {
  const { recipe } = await (await anon.call("/api/recipes/buuz")).json();
  assert.equal(recipe.ingredients.length, 7);
  assert.equal(recipe.steps[0].en.startsWith("Knead"), true);
  assert.equal((await anon.call("/api/recipes/nope-nope")).status, 404);
  assert.equal((await anon.call("/api/recipes/..%2Fx")).status, 404);
  assert.equal((await anon.call("/api/nothing")).status, 404);
  assert.equal((await anon.call("/api/recipes", { method: "PUT" })).status, 405);
});

test("adding needs an account", async () => {
  assert.equal((await anon.call("/api/recipes", { method: "POST", body: form(recipe) })).status, 401);
});

test("adding: bad input is refused field by field", async () => {
  assert.equal((await bat.call("/api/recipes", { method: "POST", body: JSON.stringify(recipe), headers: { "content-type": "application/json" } })).status, 415);
  const res = await bat.call("/api/recipes", { method: "POST", body: form({ ...recipe, title: "", cats: [] }) });
  assert.equal(res.status, 400);
  assert.deepEqual((await res.json()).error.fields, { title: "required", cats: "required" });
  const gif = new File([new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61])], "x.png", { type: "image/png" });
  const bad = await bat.call("/api/recipes", { method: "POST", body: form(recipe, gif) });
  assert.equal(bad.status, 415, "a GIF named .png is still refused");
});

test("adding with a photo, serving the photo, deleting only your own", async () => {
  const res = await bat.call("/api/recipes", { method: "POST", body: form(recipe, new File([WEBP], "a.webp", { type: "image/webp" })) });
  assert.equal(res.status, 201);
  const { recipe: made } = await res.json();
  assert.match(made.id, /^khoniny-shul-[a-z2-9]{4}$/);
  assert.equal(made.author, "Бат", "signed with the account's name");
  assert.equal(made.tone, "sky", "tone comes from the first category");
  assert.deepEqual(made.ingredients[0], { amount: 1, unit: "kg", name: { mn: "Хонины мах", en: "Хонины мах" } });
  assert.match(made.photo, /^\/api\/media\/media\//);
  assert.deepEqual((await (await bat.call("/api/me")).json()).mine, [made.id]);
  assert.deepEqual((await (await sarnai.call("/api/me")).json()).mine, []);

  const list = (await (await anon.call("/api/recipes")).json()).recipes;
  assert.equal(list[0].id, made.id, "the new recipe is first");

  const photo = await anon.call(made.photo);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get("content-type"), "image/webp");
  assert.equal(photo.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal((await photo.arrayBuffer()).byteLength, WEBP.length);

  assert.equal((await anon.call(`/api/recipes/${made.id}`, { method: "DELETE" })).status, 401);
  assert.equal((await sarnai.call(`/api/recipes/${made.id}`, { method: "DELETE" })).status, 403, "someone else's recipe");
  assert.equal((await bat.call("/api/recipes/buuz", { method: "DELETE" })).status, 403, "a recipe of a test person");
  assert.equal((await bat.call(`/api/recipes/${made.id}`, { method: "DELETE" })).status, 204);
  await Promise.all(waits);
  assert.equal((await anon.call(`/api/recipes/${made.id}`)).status, 404);
  assert.equal((await anon.call(made.photo)).status, 404, "the photo went with it");
});

test("subtitles in ingredients and steps are kept and come back on their rows", async () => {
  const env = newEnv();
  const cook = browser(env);
  await cook.signUp("Тогооч", "sections@x.mn");
  const f = new FormData();
  f.set("data", JSON.stringify({ ...recipe, ingredients: [{ heading: "Дүүргэлт" }, { amount: 500, unit: "g", name: "Мах" }, { heading: "Зуурмаг" }, { amount: 400, unit: "g", name: "Гурил" }], steps: ["Махаа татна.", { heading: "Шарах" }, "Тосонд шарна.", "Сүмстэй гаргана."] }));
  const res = await cook.call("/api/recipes", { method: "POST", body: f });
  assert.equal(res.status, 201);
  const { recipe: made } = await res.json();
  assert.equal(made.ingredientCount, 2, "a subtitle is not counted as an ingredient");
  assert.deepEqual(made.ingredients.map((i) => i.section?.mn ?? null), ["Дүүргэлт", "Зуурмаг"]);
  assert.deepEqual(made.steps.map((s) => s.section?.mn ?? null), [null, "Шарах", "Шарах"]);
  assert.deepEqual(made.steps[1], { mn: "Тосонд шарна.", en: "Тосонд шарна.", section: { mn: "Шарах", en: "Шарах" } });
  assert.equal("section" in made.steps[0], false, "no key on a row without a subtitle");
});
