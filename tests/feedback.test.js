// Stars, reports, changing your own recipe, and deleting your own account.
import test from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser, waits } from "./helpers.js";

const WEBP = Uint8Array.from(atob("UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA="), (c) => c.charCodeAt(0));
const recipe = { title: "Хонины шөл", minutes: 40, servings: 4, kcal: 380, cats: ["soup", "dinner"], ingredients: [{ amount: 1, unit: "kg", name: "Хонины мах" }], steps: ["Махаа 30 минут буцалгана."] };
const form = (data, photo, extra = {}) => {
  const f = new FormData();
  f.set("data", JSON.stringify(data));
  if (photo) f.set("photo", photo);
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};
const put = (b, path, data) => b.call(path, { method: "PUT", body: JSON.stringify(data), headers: { "content-type": "application/json" } });
const del = (b, path, data) => b.call(path, { method: "DELETE", ...(data ? { body: JSON.stringify(data), headers: { "content-type": "application/json" } } : {}) });

async function setup() {
  const env = newEnv();
  const [bat, sarnai, dorj] = [browser(env), browser(env), browser(env)];
  await bat.signUp("Бат", "bat@example.com");
  await sarnai.signUp("Сарнай", "sarnai@example.com");
  await dorj.signUp("Дорж", "dorj@example.com");
  const { recipe: made } = await (await bat.call("/api/recipes", { method: "POST", body: form(recipe) })).json();
  return { env, bat, sarnai, dorj, id: made.id };
}

test("rating: needs an account, not your own recipe, 1–5, average and count follow", async () => {
  const { env, bat, sarnai, dorj, id } = await setup();
  const path = `/api/recipes/${id}/rating`;
  assert.equal((await put(browser(env), path, { stars: 5 })).status, 401);
  assert.equal((await put(bat, path, { stars: 5 })).status, 403); // your own
  for (const stars of [0, 6, 2.5, "5", null]) assert.equal((await put(sarnai, path, { stars })).status, 400);
  assert.equal((await put(browser(env), "/api/recipes/no-such-one/rating", { stars: 3 })).status, 401);
  assert.equal((await put(sarnai, "/api/recipes/no-such-one/rating", { stars: 3 })).status, 404);

  assert.deepEqual(await (await put(sarnai, path, { stars: 5 })).json(), { rating: 5, ratingCount: 1, myRating: 5, myReview: { stars: 5, comment: null, photo: null } });
  assert.deepEqual(await (await put(dorj, path, { stars: 2 })).json(), { rating: 3.5, ratingCount: 2, myRating: 2, myReview: { stars: 2, comment: null, photo: null } });
  assert.deepEqual(await (await put(dorj, path, { stars: 4 })).json(), { rating: 4.5, ratingCount: 2, myRating: 4, myReview: { stars: 4, comment: null, photo: null } }); // rating again changes it

  const seen = (await (await sarnai.call(`/api/recipes/${id}`)).json()).recipe;
  assert.equal(seen.myRating, 5);
  assert.equal(seen.rating, 4.5);
  assert.equal(seen.ratingCount, 2);
  assert.equal((await (await browser(env).call(`/api/recipes/${id}`)).json()).recipe.myRating, null);

  assert.deepEqual(await (await del(sarnai, path)).json(), { rating: 4, ratingCount: 1, myRating: null, myReview: null });
  assert.deepEqual(await (await del(dorj, path)).json(), { rating: null, ratingCount: 0, myRating: null, myReview: null });
});

test("a review: words and a photo of the dish ride on the rating; shown on the recipe, newest first; the photo goes with it", async () => {
  const { env, sarnai, dorj, id, bat } = await setup();
  const path = `/api/recipes/${id}/rating`;
  const review = (fields, photo) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    if (photo) f.set("photo", photo);
    return f;
  };
  assert.equal((await put(sarnai, path, { stars: 5, comment: "x".repeat(501) })).status, 400);
  assert.equal((await put(sarnai, path, { stars: 5, comment: 12 })).status, 400);
  const fake = await sarnai.call(path, { method: "PUT", body: review({ stars: "5" }, new File(["<svg/>"], "a.png", { type: "image/png" })) });
  assert.equal(fake.status, 415);
  assert.deepEqual((await fake.json()).error.fields, { photo: "photo_type" });

  const first = await (await sarnai.call(path, { method: "PUT", body: review({ stars: "5", comment: "  Маш амттай болсон!  " }, new File([WEBP], "dish.webp", { type: "image/webp" })) })).json();
  assert.equal(first.myReview.comment, "Маш амттай болсон!");
  assert.match(first.myReview.photo, /^\/api\/media\//);
  assert.equal((await sarnai.call(first.myReview.photo)).status, 200);
  await put(dorj, path, { stars: 3, comment: "Давс их байна" });
  await put(bat, path, { stars: 1 }).catch(() => {}); // the owner cannot

  const seen = (await (await browser(env).call(`/api/recipes/${id}`)).json()).recipe;
  assert.deepEqual(seen.reviews.map((r) => [r.name, r.stars, r.comment]), [["Дорж", 3, "Давс их байна"], ["Сарнай", 5, "Маш амттай болсон!"]]);
  assert.equal(seen.reviews[1].photo, first.myReview.photo);
  assert.equal(seen.myReview, null);
  assert.deepEqual((await (await sarnai.call(`/api/recipes/${id}`)).json()).recipe.myReview, first.myReview);

  // stars only: the words and the photo stay; removePhoto takes the photo away (and its file)
  const again = await (await put(sarnai, path, { stars: 4 })).json();
  assert.deepEqual(again.myReview, { ...first.myReview, stars: 4 });
  const noPhoto = await (await sarnai.call(path, { method: "PUT", body: review({ stars: "4", removePhoto: "1" }) })).json();
  assert.equal(noPhoto.myReview.photo, null);
  await Promise.all(waits);
  assert.equal((await sarnai.call(first.myReview.photo)).status, 404);

  // taking the review back takes its photo too
  const second = await (await sarnai.call(path, { method: "PUT", body: review({ stars: "4" }, new File([WEBP], "d.webp", { type: "image/webp" })) })).json();
  await del(sarnai, path);
  await Promise.all(waits);
  assert.equal((await sarnai.call(second.myReview.photo)).status, 404);
  const after = (await (await browser(env).call(`/api/recipes/${id}`)).json()).recipe;
  assert.deepEqual(after.reviews.map((r) => r.name), ["Дорж"]);
});

test("the list says how each recipe's author stands (their best achievement)", async () => {
  const { env, bat, sarnai } = await setup();
  await sarnai.call(`/api/follow/${(await (await bat.call("/api/me")).json()).user.id}`, { method: "PUT" });
  const { recipes } = await (await browser(env).call("/api/recipes")).json();
  const mine = recipes.find((r) => r.author === "Бат");
  assert.equal(mine.authorRank, 0); // one recipe and one follower: Lv 1, no rank yet
  assert.ok(recipes.every((r) => r.authorRank == null || (Number.isInteger(r.authorRank) && r.authorRank >= 0 && r.authorRank <= 5)));
});

test("changing your own recipe: only yours, ratings stay, photo kept / replaced / removed", async () => {
  const { env, bat, sarnai, id } = await setup();
  await put(sarnai, `/api/recipes/${id}/rating`, { stars: 4 });
  const next = { ...recipe, title: "Хонины шөл (шинэ)", minutes: 55, cats: ["lunch"], ingredients: [{ amount: 2, unit: "kg", name: "Мах" }, { amount: 1, unit: "", name: "Сонгино" }], steps: ["Нэг.", "Хоёр."] };
  const edit = (b, data, photo, extra) => b.call(`/api/recipes/${id}`, { method: "PUT", body: form(data, photo, extra) });

  assert.equal((await edit(browser(env), next)).status, 401);
  assert.equal((await edit(sarnai, next)).status, 403);
  assert.equal((await bat.call("/api/recipes/no-such-one", { method: "PUT", body: form(next) })).status, 404);
  const bad = await edit(bat, { ...next, title: "" });
  assert.equal(bad.status, 400);
  assert.ok((await bad.json()).error.fields.title);
  assert.equal((await (await bat.call(`/api/recipes/${id}`)).json()).recipe.title.mn, "Хонины шөл"); // the bad try changed nothing

  const res = await edit(bat, next);
  assert.equal(res.status, 200);
  const { recipe: got } = await res.json();
  assert.equal(got.id, id);
  assert.equal(got.title.mn, "Хонины шөл (шинэ)");
  assert.equal(got.minutes, 55);
  assert.deepEqual(got.cats, ["lunch"]);
  assert.equal(got.ingredients.length, 2);
  assert.equal(got.ingredientCount, 2);
  assert.equal(got.steps.length, 2);
  assert.equal(got.rating, 4); // the rating of the old version stays
  assert.equal(got.author, "Бат");

  // photo: added, kept when nothing is sent, replaced, removed
  const photoOf = async () => (await (await bat.call(`/api/recipes/${id}`)).json()).recipe.photo;
  assert.equal(await photoOf(), null);
  await edit(bat, next, new Blob([WEBP], { type: "image/webp" }));
  const first = await photoOf();
  assert.match(first, /^\/api\/media\//);
  await edit(bat, next);
  assert.equal(await photoOf(), first);
  await edit(bat, next, new Blob([WEBP], { type: "image/webp" }));
  const second = await photoOf();
  assert.notEqual(second, first);
  await Promise.all(waits);
  assert.equal((await bat.call(first)).status, 404); // the old picture is gone from R2
  assert.equal((await bat.call(second)).status, 200);
  await edit(bat, next, null, { removePhoto: "1" });
  assert.equal(await photoOf(), null);
  await Promise.all(waits);
  assert.equal((await bat.call(second)).status, 404);
});

test("report: needs an account, a known reason, one per person per recipe, not your own", async () => {
  const { env, bat, sarnai, dorj, id } = await setup();
  const path = `/api/recipes/${id}/report`;
  const send = (b, data) => b.post(path, data);
  assert.equal((await send(browser(env), { reason: "spam" })).status, 401);
  assert.equal((await send(bat, { reason: "spam" })).status, 403);
  assert.equal((await send(sarnai, { reason: "nope" })).status, 400);
  assert.equal((await send(sarnai, { reason: "spam", note: "x".repeat(301) })).status, 400);
  assert.equal((await sarnai.post("/api/recipes/no-such-one/report", { reason: "spam" })).status, 404);

  assert.equal((await send(sarnai, { reason: "spam", note: "  hi  " })).status, 201);
  assert.equal((await send(sarnai, { reason: "wrong" })).status, 201); // the same person again: changed, not doubled
  assert.equal((await send(dorj, { reason: "offensive" })).status, 201);
  const rows = (await env.DB.prepare("SELECT reason, note FROM reports ORDER BY id").all()).results;
  assert.deepEqual(rows, [{ reason: "wrong", note: null }, { reason: "offensive", note: null }]);
});

test("deleting the account: password (or email for Google), everything personal goes, recipes stay nameless", async () => {
  const { env, bat, sarnai, id } = await setup();
  await put(sarnai, `/api/recipes/${id}/rating`, { stars: 5 });
  await sarnai.call(`/api/saved/${id}`, { method: "PUT" });
  await bat.call("/api/me/photo", { method: "PUT", body: (() => { const f = new FormData(); f.set("photo", new Blob([WEBP], { type: "image/webp" })); return f; })() });

  assert.equal((await del(browser(env), "/api/me", { current: "x" })).status, 401);
  const wrong = await del(sarnai, "/api/me", { current: "not my password" });
  assert.equal(wrong.status, 400);
  assert.equal((await wrong.json()).error.fields.current, "wrong");
  assert.equal((await sarnai.call("/api/me")).status, 200);

  // the person who rated: gone, and the recipe's average follows
  assert.equal((await del(sarnai, "/api/me", { current: "correct horse" })).status, 204);
  assert.equal((await (await sarnai.call("/api/me")).json()).user, null);
  assert.equal((await env.DB.prepare("SELECT count(*) AS n FROM users WHERE email = 'sarnai@example.com'").first("n")), 0);
  const row = await env.DB.prepare("SELECT rating, rating_count FROM recipes WHERE id = ?").bind(id).first();
  assert.deepEqual(row, { rating: null, rating_count: 0 });
  assert.equal((await browser(env).post("/api/auth/login", { email: "sarnai@example.com", password: "correct horse" })).status, 401);

  // the author: the recipe stays, with no name; the photo is gone from R2
  const photo = (await (await bat.call("/api/me")).json()).user.photo;
  assert.equal((await del(bat, "/api/me", { current: "correct horse" })).status, 204);
  await Promise.all(waits);
  assert.equal((await bat.call(photo)).status, 404);
  const left = (await (await browser(env).call(`/api/recipes/${id}`)).json()).recipe;
  assert.equal(left.author, null);
  assert.equal(left.title.mn, "Хонины шөл");
});

test("deleting a Google account asks for the email instead of a password", async () => {
  const env = newEnv();
  await env.DB.prepare("INSERT INTO users (id, name, email, google_id, email_verified_at) VALUES ('g1', 'Гэрэл', 'gerel@example.com', 'sub-1', '2026-01-01T00:00:00Z')").run();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, 'g1', '2099-01-01T00:00:00Z')").bind(await (await import("../backend/http.js")).sha256("a".repeat(43))).run();
  const res = (data) => fetchAs(env, data);
  const fetchAs = async (env, data) => (await import("../backend/index.js")).default.fetch(new Request("http://x/api/me", { method: "DELETE", body: JSON.stringify(data), headers: { "content-type": "application/json", cookie: `session=${"a".repeat(43)}` } }), env, { waitUntil() {} });
  assert.equal((await res({})).status, 400);
  assert.equal((await res({ email: "other@example.com" })).status, 400);
  assert.equal((await res({ email: " Gerel@Example.com " })).status, 204);
  assert.equal(await env.DB.prepare("SELECT count(*) AS n FROM users").first("n"), 0);
});
