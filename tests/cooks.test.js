// The best cooks (home page): the highest level first, from each author's achievements.
import test from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser } from "./helpers.js";

const recipe = { title: "Хонины шөл", minutes: 40, servings: 4, kcal: 380, cats: ["soup"], ingredients: [{ amount: 1, unit: "kg", name: "Хонины мах" }], steps: ["Махаа буцалгана."] };
const add = (b, title, cats = ["soup"]) => {
  const f = new FormData();
  f.set("data", JSON.stringify({ ...recipe, title, cats }));
  return b.call("/api/recipes", { method: "POST", body: f });
};

test("the best cooks: the highest level first, never an email, people without recipes left out", async () => {
  const env = newEnv();
  const [bat, sarnai, dorj] = [browser(env), browser(env), browser(env)];
  await bat.signUp("Бат", "bat@example.com");
  await sarnai.signUp("Сарнай", "sarnai@example.com");
  await dorj.signUp("Дорж", "dorj@example.com");
  for (const [i, cats] of [["soup"], ["dessert"], ["dinner"], ["lunch"], ["breakfast"]].entries()) await add(sarnai, `Сарнайн жор ${i + 1}`, cats);
  await add(bat, "Батын жор");
  const { cooks } = await (await browser(env).call("/api/cooks")).json();
  assert.deepEqual(cooks.map((c) => c.name), ["Сарнай", "Бат"]);
  assert.equal(cooks[0].recipeCount, 5);
  assert.ok(cooks[0].lv > cooks[1].lv);
  assert.deepEqual(Object.keys(cooks[0]).sort(), ["followerCount", "id", "lv", "name", "photo", "rank", "recipeCount"]);
  assert.equal((await browser(env).call("/api/cooks", { method: "POST" })).status, 405);
});
