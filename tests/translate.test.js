// Adding a recipe in one language fills in the other (backend/translate.js), with a stand-in for Workers AI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser, waits } from "./helpers.js";
import { sourceLang, readAnswer } from "../backend/translate.js";

const form = (data) => {
  const f = new FormData();
  f.set("data", JSON.stringify(data));
  return f;
};
const mn = { title: "Хонины шөл", minutes: 40, servings: 4, kcal: 380, cats: ["soup"], ingredients: [{ amount: 1, unit: "kg", name: "Хонины мах" }, { amount: 2, unit: "pcs", name: "Төмс" }], steps: ["Махаа 30 минут буцалгана.", "Төмсөө хийнэ."] };
const en = { ...mn, title: "Mutton soup", ingredients: [{ amount: 1, unit: "kg", name: "Mutton" }, { amount: 2, unit: "pcs", name: "Potato" }], steps: ["Boil the meat for 30 minutes.", "Add the potatoes."] };

// answers with `reply` (or a function of the request) the way the binding does, and keeps what it was asked
const fakeAI = (reply) => {
  const asked = [];
  return { asked, run: async (model, input) => (asked.push({ model, input }), { response: typeof reply === "function" ? reply(input) : reply }) };
};
const settle = async () => {
  await Promise.all(waits.splice(0));
};
const add = async (env, data) => {
  const cook = browser(env);
  await cook.signUp("Тогооч", `cook${Math.random()}@x.mn`);
  const res = await cook.call("/api/recipes", { method: "POST", body: form(data) });
  assert.equal(res.status, 201);
  const { recipe } = await res.json();
  await settle();
  return { cook, recipe: (await (await cook.call(`/api/recipes/${recipe.id}`)).json()).recipe };
};

test("the written language is the one with more letters of its script", () => {
  assert.equal(sourceLang(["Хонины шөл", "Махаа 30 минут буцалгана."]), "mn");
  assert.equal(sourceLang(["Mutton soup", "Boil 30 minutes"]), "en");
});

test("an answer that does not fit the recipe is not used", () => {
  const data = { title: "a", ingredients: ["b"], steps: ["c"] };
  assert.deepEqual(readAnswer('Here: {"title":"A","ingredients":["B"],"steps":["C"]}', data), { title: "A", ingredients: ["B"], steps: ["C"] });
  assert.equal(readAnswer('{"title":"A","ingredients":[],"steps":["C"]}', data), null, "an item missing");
  assert.equal(readAnswer('{"title":"","ingredients":["B"],"steps":["C"]}', data), null, "an empty text");
  assert.equal(readAnswer(`{"title":"${"x".repeat(121)}","ingredients":["B"],"steps":["C"]}`, data), null, "too long for its column");
  assert.equal(readAnswer("sorry", data), null);
  const withAbout = { ...data, about: "d" };
  assert.deepEqual(readAnswer('{"title":"A","about":"D","ingredients":["B"],"steps":["C"]}', withAbout), { title: "A", about: "D", ingredients: ["B"], steps: ["C"] });
  assert.equal(readAnswer('{"title":"A","ingredients":["B"],"steps":["C"]}', withAbout), null, "the about missing");
});

test("the short word about the dish is kept, translated, changed and taken away with the recipe", async () => {
  const AI = fakeAI((input) => {
    const data = JSON.parse(input.messages[1].content);
    return JSON.stringify({ title: "Mutton soup", ...(data.about && { about: `${data.about} (en)` }), ingredients: ["Mutton", "Potato"], steps: en.steps });
  });
  const env = newEnv({ AI });
  const { cook, recipe } = await add(env, { ...mn, about: "Хүйтэн өдөр дулаацуулна." });
  assert.match(AI.asked[0].input.messages[1].content, /"about":"Хүйтэн өдөр дулаацуулна."/);
  assert.deepEqual(recipe.about, { mn: "Хүйтэн өдөр дулаацуулна.", en: "Хүйтэн өдөр дулаацуулна. (en)" });

  const put = (data) => cook.call(`/api/recipes/${recipe.id}`, { method: "PUT", body: form(data) });
  assert.equal((await put({ ...mn, about: "Гэр бүлээрээ иддэг шөл." })).status, 200);
  await settle();
  const changed = (await (await cook.call(`/api/recipes/${recipe.id}`)).json()).recipe;
  assert.deepEqual(changed.about, { mn: "Гэр бүлээрээ иддэг шөл.", en: "Гэр бүлээрээ иддэг шөл. (en)" });

  assert.equal((await put(mn)).status, 200);
  await settle();
  assert.equal((await (await cook.call(`/api/recipes/${recipe.id}`)).json()).recipe.about, null);
  assert.equal(AI.asked.at(-1).input.messages[1].content.includes("about"), false, "nothing to translate");
});

test("a recipe written in Mongolian gets its English side", async () => {
  const AI = fakeAI(JSON.stringify({ title: en.title, ingredients: en.ingredients.map((i) => i.name), steps: en.steps }));
  const { recipe } = await add(newEnv({ AI }), mn);
  assert.equal(AI.asked.length, 1);
  assert.match(AI.asked[0].input.messages[0].content, /from Mongolian .* to English/);
  assert.deepEqual(recipe.title, { mn: mn.title, en: en.title });
  assert.deepEqual(recipe.ingredients.map((i) => i.name), [{ mn: "Хонины мах", en: "Mutton" }, { mn: "Төмс", en: "Potato" }]);
  assert.deepEqual(recipe.steps, [{ mn: mn.steps[0], en: en.steps[0] }, { mn: mn.steps[1], en: en.steps[1] }]);
});

test("a recipe written in English gets its Mongolian side, and an edit is translated again", async () => {
  const AI = fakeAI((input) => {
    const data = JSON.parse(input.messages[1].content);
    return JSON.stringify({ title: `${data.title} (mn)`, ingredients: data.ingredients.map((s) => `${s} (mn)`), steps: data.steps.map((s) => `${s} (mn)`) });
  });
  const env = newEnv({ AI });
  const { cook, recipe } = await add(env, en);
  assert.match(AI.asked[0].input.messages[0].content, /from English to Mongolian/);
  assert.deepEqual(recipe.title, { mn: "Mutton soup (mn)", en: "Mutton soup" });

  const res = await cook.call(`/api/recipes/${recipe.id}`, { method: "PUT", body: form({ ...en, title: "Lamb soup" }) });
  assert.equal(res.status, 200);
  await settle();
  const again = (await (await cook.call(`/api/recipes/${recipe.id}`)).json()).recipe;
  assert.deepEqual(again.title, { mn: "Lamb soup (mn)", en: "Lamb soup" });
});

test("when the translation fails, the recipe keeps its own text on both sides", async () => {
  const { recipe } = await add(newEnv({ AI: fakeAI("not json") }), mn);
  assert.deepEqual(recipe.title, { mn: mn.title, en: mn.title });
  const broken = { run: async () => { throw new Error("down"); } };
  const second = await add(newEnv({ AI: broken }), mn);
  assert.deepEqual(second.recipe.title, { mn: mn.title, en: mn.title });
});

test("subtitles are translated once each, on every row they head", async () => {
  const AI = fakeAI((input) => {
    const data = JSON.parse(input.messages[1].content);
    return JSON.stringify({ title: en.title, ingredients: en.ingredients.map((i) => i.name), steps: en.steps, sections: data.sections.map((s) => (s === "Шөл" ? "Soup" : "Garnish")) });
  });
  const { recipe } = await add(newEnv({ AI }), { ...mn, ingredients: [{ heading: "Шөл" }, mn.ingredients[0], { heading: "Чимэглэл" }, mn.ingredients[1]], steps: [{ heading: "Шөл" }, ...mn.steps] });
  assert.match(AI.asked[0].input.messages[1].content, /"sections":\["Шөл","Чимэглэл"\]/);
  assert.deepEqual(recipe.ingredients.map((i) => i.section), [{ mn: "Шөл", en: "Soup" }, { mn: "Чимэглэл", en: "Garnish" }]);
  assert.deepEqual(recipe.steps.map((s) => s.section), [{ mn: "Шөл", en: "Soup" }, { mn: "Шөл", en: "Soup" }]);
  assert.equal(readAnswer('{"title":"A","ingredients":["B"],"steps":["C"]}', { title: "a", ingredients: ["b"], steps: ["c"], sections: ["d"] }), null, "the subtitles missing");
});
