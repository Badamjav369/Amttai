// Your own account: the name (and the author name on your recipes), the password, and the photo.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser, waits } from "./helpers.js";

let env;
let b;
beforeEach(() => {
  env = newEnv();
  b = browser(env);
});

const send = (path, method, data) => b.call(path, { method, body: JSON.stringify(data), headers: { "content-type": "application/json" } });
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8]);
const photoForm = (bytes, type = "image/png") => {
  const form = new FormData();
  form.set("photo", new File([bytes], "me.png", { type }));
  return form;
};

test("everything here needs a signed-in person", async () => {
  assert.equal((await send("/api/me", "PATCH", { name: "X" })).status, 401);
  assert.equal((await send("/api/me/password", "POST", { current: "a", next: "long enough" })).status, 401);
  assert.equal((await b.call("/api/me/photo", { method: "PUT", body: photoForm(PNG) })).status, 401);
  assert.equal((await b.call("/api/me/photo", { method: "DELETE" })).status, 401);
});

test("a new name is checked, kept, and shown on the recipes the person added", async () => {
  await b.signUp("Бат", "bat@example.com");
  await env.DB.prepare("INSERT INTO recipes (id, user_id, title_mn, title_en, author, tone, minutes, servings) VALUES ('mine-1', (SELECT id FROM users), 'A', 'A', 'Бат', 'butter', 10, 2)").run();

  const bad = await send("/api/me", "PATCH", { name: "  " });
  assert.equal(bad.status, 400);
  assert.deepEqual((await bad.json()).error.fields, { name: "required" });
  assert.equal((await send("/api/me", "PATCH", { name: "x".repeat(41) })).status, 400);

  const res = await send("/api/me", "PATCH", { name: " Болд " });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).user.name, "Болд");
  assert.equal((await (await b.call("/api/me")).json()).user.name, "Болд");
  assert.equal((await env.DB.prepare("SELECT author FROM recipes WHERE id = 'mine-1'").first()).author, "Болд");
});

test("the password: the current one is needed, the new one is checked, the old one stops working", async () => {
  await b.signUp("Бат", "bat@example.com", "correct horse");
  assert.equal((await (await b.call("/api/me")).json()).user.hasPassword, true);

  const wrong = await send("/api/me/password", "POST", { current: "nope nope", next: "brand new pass" });
  assert.equal(wrong.status, 400);
  assert.deepEqual((await wrong.json()).error.fields, { current: "wrong" });
  const short = await send("/api/me/password", "POST", { current: "correct horse", next: "short" });
  assert.deepEqual((await short.json()).error.fields, { next: "too_short" });

  const ok = await send("/api/me/password", "POST", { current: "correct horse", next: "brand new pass" });
  assert.equal(ok.status, 200);
  assert.equal((await b.call("/api/me")).status, 200);
  assert.equal((await (await b.call("/api/me")).json()).user.email, "bat@example.com", "this browser is still signed in");

  assert.equal((await browser(env).post("/api/auth/login", { email: "bat@example.com", password: "correct horse" })).status, 401);
  assert.equal((await browser(env).post("/api/auth/login", { email: "bat@example.com", password: "brand new pass" })).status, 200);
});

test("other sessions end when the password changes", async () => {
  await b.signUp("Бат", "bat@example.com", "correct horse");
  const phone = browser(env);
  await phone.post("/api/auth/login", { email: "bat@example.com", password: "correct horse" });
  assert.equal((await (await phone.call("/api/me")).json()).user.name, "Бат");
  await send("/api/me/password", "POST", { current: "correct horse", next: "brand new pass" });
  assert.equal((await (await phone.call("/api/me")).json()).user, null);
});

test("a Google account can set a first password without a current one", async () => {
  await b.signUp("Бат", "bat@example.com");
  await env.DB.prepare("UPDATE users SET password_hash = NULL, google_id = 'g1'").run();
  assert.equal((await (await b.call("/api/me")).json()).user.hasPassword, false);
  const res = await send("/api/me/password", "POST", { next: "first password" });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).user.hasPassword, true);
});

test("the photo: only real images, ≤ 5 MB; a new one replaces the old; it can be removed", async () => {
  await b.signUp("Бат", "bat@example.com");
  const fake = await b.call("/api/me/photo", { method: "PUT", body: photoForm(new TextEncoder().encode("<script>alert(1)</script>"), "image/png") });
  assert.equal(fake.status, 415);
  assert.deepEqual((await fake.json()).error.fields, { photo: "photo_type" });
  assert.equal((await b.call("/api/me/photo", { method: "PUT", body: photoForm(new Uint8Array(5 * 1024 * 1024 + 1)) })).status, 413);

  const first = await b.call("/api/me/photo", { method: "PUT", body: photoForm(PNG) });
  assert.equal(first.status, 200);
  const url = (await first.json()).user.photo;
  assert.match(url, /^\/api\/media\/media\/[\w-]{36}\/[0-9a-f-]{36}$/);
  const served = await b.call(url);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get("content-type"), "image/png");

  const second = await b.call("/api/me/photo", { method: "PUT", body: photoForm(PNG) });
  const url2 = (await second.json()).user.photo;
  assert.notEqual(url2, url);
  await Promise.all(waits);
  assert.equal((await b.call(url)).status, 404, "the old photo is gone");
  assert.equal((await b.call(url2)).status, 200);

  const removed = await b.call("/api/me/photo", { method: "DELETE" });
  assert.equal((await removed.json()).user.photo, null);
  await Promise.all(waits);
  assert.equal((await b.call(url2)).status, 404);
});

test("the cover picture: same rules as the photo, kept apart from it, shown on the public page", async () => {
  const coverForm = (bytes, type = "image/png") => {
    const form = new FormData();
    form.set("cover", new File([bytes], "cover.png", { type }));
    return form;
  };
  assert.equal((await b.call("/api/me/cover", { method: "PUT", body: coverForm(PNG) })).status, 401);
  assert.equal((await b.call("/api/me/cover", { method: "DELETE" })).status, 401);
  await b.signUp("Бат", "bat@example.com");
  const fake = await b.call("/api/me/cover", { method: "PUT", body: coverForm(new TextEncoder().encode("<svg></svg>"), "image/png") });
  assert.equal(fake.status, 415);
  assert.deepEqual((await fake.json()).error.fields, { cover: "photo_type" });
  assert.equal((await b.call("/api/me/cover", { method: "PUT", body: coverForm(new Uint8Array(5 * 1024 * 1024 + 1)) })).status, 413);
  assert.equal((await b.call("/api/me/cover", { method: "PUT", body: photoForm(PNG) })).status, 400, "the field is called cover");

  const photo = (await (await b.call("/api/me/photo", { method: "PUT", body: photoForm(PNG) })).json()).user.photo;
  const first = await (await b.call("/api/me/cover", { method: "PUT", body: coverForm(PNG) })).json();
  assert.match(first.user.cover, /^\/api\/media\/media\/[\w-]{36}\/[0-9a-f-]{36}$/);
  assert.equal(first.user.photo, photo, "the photo stays");
  const id = first.user.id;
  assert.equal((await (await b.call(`/api/people/${id}`)).json()).person.cover, first.user.cover);

  const second = (await (await b.call("/api/me/cover", { method: "PUT", body: coverForm(PNG) })).json()).user.cover;
  await Promise.all(waits);
  assert.equal((await b.call(first.user.cover)).status, 404, "the old cover is gone");
  assert.equal((await b.call(photo)).status, 200, "the photo is untouched");

  const removed = await (await b.call("/api/me/cover", { method: "DELETE" })).json();
  assert.equal(removed.user.cover, null);
  assert.equal(removed.user.photo, photo);
  await Promise.all(waits);
  assert.equal((await b.call(second)).status, 404);
  assert.equal((await (await b.call("/api/me")).json()).user.cover, null);
});
