// Paid places: the 4 first places of the Recipes page and the home page's recipe of the day.
import test from "node:test";
import assert from "node:assert/strict";
import { filterRecipes } from "../frontend/js/core/filter.js";
import { promotedFirst, spotlightToday } from "../frontend/js/core/promo.js";
import { newEnv } from "./helpers.js";
import { seed } from "../scripts/seed.mjs";
import worker from "../backend/index.js";

const R = (id, promo = null, cats = ["soup"], createdAt = "2026-01-01") => ({ id, title: { mn: id, en: id }, promo, cats, minutes: 10, rating: 4, createdAt, ingredientCount: 3 });
const ids = (list) => list.map((r) => r.id);
const noon = new Date("2026-05-01T12:00:00Z");

test("the list reads: the VIP, then every Онцлох, then the others in their order", () => {
  const list = [R("a"), R("b", "vip"), R("c"), R("d", "spotlight"), R("e", "vip"), R("f", "vip"), R("g", "vip"), R("h", "vip")];
  const out = ids(promotedFirst(list, noon));
  assert.equal(out[0], "d");
  assert.deepEqual(out.slice(1, 6).sort(), ["b", "e", "f", "g", "h"], "every Онцлох right after the VIP");
  assert.deepEqual(out.slice(6), ["a", "c"], "then the others in their order");
  assert.equal(new Set(out).size, list.length, "nobody is shown twice or dropped");
  assert.deepEqual(ids(promotedFirst([R("a"), R("b")], noon)), ["a", "b"], "nothing paid: nothing changes");
  const two = [R("v1", "vip"), R("s1", "spotlight"), R("s2", "spotlight"), R("v2", "vip")];
  const order = ids(promotedFirst(two, noon));
  assert.deepEqual(order.slice(0, 2).sort(), ["s1", "s2"], "every VIP comes before every Онцлох");
});

test("every paid recipe comes before every other one, wherever it was in the list", () => {
  const others = Array.from({ length: 20 }, (_, i) => R(`o${i}`));
  const paid = Array.from({ length: 6 }, (_, i) => R(`p${i}`, "vip"));
  const out = promotedFirst([...others.slice(0, 10), ...paid, ...others.slice(10)], noon);
  const at = out.map((r, i) => (r.promo ? i : -1)).filter((i) => i >= 0);
  assert.deepEqual(at, [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(ids(out.slice(6)), ids(others), "the others keep their order");
});

test("paid recipes of a kind take turns every hour", () => {
  const list = ["v1", "v2", "v3", "v4", "v5"].map((id) => R(id, "vip"));
  const at = (h) => ids(promotedFirst(list, new Date(`2026-05-01T${h}:00:00Z`)).slice(0, 4)).join();
  assert.notEqual(at("10"), at("11"));
  assert.equal(at("10"), at("10"));
});

test("a search or category only shows promoted recipes that match it", () => {
  const list = [R("soup-a", null, ["soup"]), R("cake", "vip", ["dessert"]), R("soup-b", "vip", ["soup"])];
  assert.deepEqual(ids(filterRecipes(list, { q: "", cat: "soup", sort: "new" }, noon)), ["soup-b", "soup-a"]);
  assert.deepEqual(ids(filterRecipes(list, { q: "cake", cat: "all", sort: "new" }, noon)), ["cake"]);
});

test("the spotlight (VIP) is always first, even in a search it does not match; vip only where it matches", () => {
  const list = [R("soup-a", null, ["soup"]), R("cake", "vip", ["dessert"]), R("star", "spotlight", ["dessert"]), R("soup-b", "vip", ["soup"])];
  assert.deepEqual(ids(filterRecipes(list, { q: "", cat: "soup", sort: "new" }, noon)), ["star", "soup-b", "soup-a"]);
  assert.deepEqual(ids(filterRecipes(list, { q: "", cat: "all", sort: "new" }, noon)).slice(0, 1), ["star"]);
});

test("the recipe of the day is a paid spotlight, several take turns by day", () => {
  assert.equal(spotlightToday([R("a"), R("b", "vip")]), null);
  const list = [R("s1", "spotlight"), R("s2", "spotlight")];
  const day = (d) => spotlightToday(list, new Date(`2026-05-0${d}T12:00:00Z`)).id;
  assert.notEqual(day(1), day(2));
  assert.equal(day(1), day(3));
});

test("the API shows a promotion only while its time runs", async () => {
  const env = newEnv();
  await seed(env);
  const promoOf = async () => Object.fromEntries((await (await worker.fetch(new Request("http://x/api/recipes"), env, {})).json()).recipes.map((r) => [r.id, r.promo]));
  const now = await promoOf();
  assert.equal(now.cheeseburger, "spotlight");
  assert.equal(now.buuz, "vip");
  assert.equal(now.waffles, null);
  await env.DB.prepare("UPDATE recipes SET promo_until = '2020-01-01T00:00:00.000Z' WHERE id = 'buuz'").run();
  assert.equal((await promoOf()).buuz, null);
  const one = await (await worker.fetch(new Request("http://x/api/recipes/cheeseburger"), env, {})).json();
  assert.equal(one.recipe.promo, "spotlight");
});

test("a recipe carries its owner's photo (for the VIP card)", async () => {
  const env = newEnv();
  await seed(env);
  const owner = await env.DB.prepare("SELECT user_id FROM recipes WHERE id = 'cheeseburger'").first("user_id");
  if (owner) await env.DB.prepare("UPDATE users SET photo = '/api/media/u.webp' WHERE id = ?").bind(owner).run();
  const { recipes } = await (await worker.fetch(new Request("http://x/api/recipes"), env, {})).json();
  const burger = recipes.find((r) => r.id === "cheeseburger");
  assert.equal(burger.authorPhoto, owner ? "/api/media/u.webp" : null);
  assert.ok(recipes.every((r) => "authorPhoto" in r));
});
