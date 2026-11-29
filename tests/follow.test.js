// A person's public page, following people, and the list of people you follow.
import test from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser } from "./helpers.js";

const recipe = { title: "Хонины шөл", minutes: 40, servings: 4, kcal: 380, cats: ["soup"], ingredients: [{ amount: 1, unit: "kg", name: "Хонины мах" }], steps: ["Махаа буцалгана."] };
const add = async (b) => {
  const f = new FormData();
  f.set("data", JSON.stringify(recipe));
  return (await (await b.call("/api/recipes", { method: "POST", body: f })).json()).recipe;
};
const put = (b, path) => b.call(path, { method: "PUT" });
const del = (b, path) => b.call(path, { method: "DELETE" });

async function setup() {
  const env = newEnv();
  const [bat, sarnai, dorj] = [browser(env), browser(env), browser(env)];
  const batUser = await bat.signUp("Бат", "bat@example.com");
  const sarnaiUser = await sarnai.signUp("Сарнай", "sarnai@example.com");
  const dorjUser = await dorj.signUp("Дорж", "dorj@example.com");
  return { env, bat, sarnai, dorj, batUser, sarnaiUser, dorjUser };
}

test("a public page shows the person and their recipes, never their email", async () => {
  const { env, bat, sarnai, batUser } = await setup();
  const made = await add(bat);
  assert.equal(made.authorId, batUser.id, "a recipe links to its owner");
  const res = await sarnai.call(`/api/people/${batUser.id}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual({ name: body.person.name, recipeCount: body.person.recipeCount, followerCount: body.person.followerCount, following: body.person.following }, { name: "Бат", recipeCount: 1, followerCount: 0, following: false });
  assert.deepEqual(body.recipes.map((r) => r.id), [made.id]);
  assert.ok(!JSON.stringify(body).includes("example.com"), "no email anywhere");
  assert.equal((await browser(env).call(`/api/people/${batUser.id}`)).status, 200, "a guest can look");
  assert.equal((await sarnai.call("/api/people/no-such-person")).status, 404);
  assert.equal((await sarnai.call("/api/people/00000000-0000-0000-0000-000000000000")).status, 404);
});

test("following: needs an account, not yourself, once per person, and it can be taken back", async () => {
  const { env, bat, sarnai, dorj, batUser, sarnaiUser } = await setup();
  assert.equal((await put(browser(env), `/api/follow/${batUser.id}`)).status, 401);
  assert.equal((await put(bat, `/api/follow/${batUser.id}`)).status, 400, "not yourself");
  assert.equal((await put(sarnai, "/api/follow/00000000-0000-0000-0000-000000000000")).status, 404);
  assert.equal((await put(sarnai, "/api/follow/nope")).status, 404);

  assert.equal((await put(sarnai, `/api/follow/${batUser.id}`)).status, 204);
  assert.equal((await put(sarnai, `/api/follow/${batUser.id}`)).status, 204, "again: nothing changes");
  assert.equal((await put(dorj, `/api/follow/${batUser.id}`)).status, 204);
  const page = await (await sarnai.call(`/api/people/${batUser.id}`)).json();
  assert.equal(page.person.followerCount, 2);
  assert.equal(page.person.following, true);
  assert.equal((await (await bat.call(`/api/people/${batUser.id}`)).json()).person.following, false, "your own page: you do not follow yourself");

  assert.deepEqual((await (await sarnai.call("/api/me")).json()).following, [batUser.id], "me tells who you follow");
  assert.equal((await del(sarnai, `/api/follow/${batUser.id}`)).status, 204);
  assert.deepEqual((await (await sarnai.call("/api/me")).json()).following, []);
  assert.equal((await (await sarnai.call(`/api/people/${batUser.id}`)).json()).person.followerCount, 1);
  assert.equal((await del(sarnai, `/api/follow/${batUser.id}`)).status, 204, "taking back twice is fine");
  assert.equal((await put(bat, `/api/follow/${sarnaiUser.id}`)).status, 204, "following goes one way");
  assert.deepEqual((await (await sarnai.call("/api/me")).json()).following, []);
});

test("the people you follow: newest first, with how many recipes they have", async () => {
  const { env, bat, sarnai, dorj, batUser, dorjUser } = await setup();
  assert.equal((await browser(env).call("/api/following")).status, 401);
  await add(bat);
  await add(bat);
  await put(sarnai, `/api/follow/${batUser.id}`);
  await put(sarnai, `/api/follow/${dorjUser.id}`);
  const { people } = await (await sarnai.call("/api/following")).json();
  assert.deepEqual(people.map((p) => [p.name, p.recipeCount]), [["Дорж", 0], ["Бат", 2]]);
  assert.ok(people.every((p) => !("email" in p)));
  assert.deepEqual((await (await dorj.call("/api/following")).json()).people, []);
});

test("deleting an account removes it from every follow list", async () => {
  const { sarnai, bat, batUser } = await setup();
  await put(sarnai, `/api/follow/${batUser.id}`);
  const gone = await bat.call("/api/me", { method: "DELETE", body: JSON.stringify({ current: "correct horse" }), headers: { "content-type": "application/json" } });
  assert.equal(gone.status, 204);
  assert.deepEqual((await (await sarnai.call("/api/following")).json()).people, []);
  assert.deepEqual((await (await sarnai.call("/api/me")).json()).following, []);
});
