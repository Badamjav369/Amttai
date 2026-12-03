// Accounts: signing up and in with a password, signing out, saving recipes, Google sign-in, and what is refused.
import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser } from "./helpers.js";
import { seed } from "../scripts/seed.mjs";

const CLIENT = "test-client.apps.googleusercontent.com";
let env;
let b;
beforeEach(() => {
  env = newEnv({ GOOGLE_CLIENT_ID: CLIENT });
  b = browser(env);
});

test("signing up: fields are checked, the person is signed in, the password is not kept", async () => {
  const bad = await b.post("/api/auth/register", { name: "", email: "nope", password: "short" });
  assert.equal(bad.status, 400);
  assert.deepEqual((await bad.json()).error.fields, { name: "required", email: "invalid", password: "too_short" });

  const res = await b.post("/api/auth/register", { name: "Бат", email: " Bat@Example.com ", password: "correct horse" });
  assert.equal(res.status, 201);
  const cookie = res.headers.getSetCookie()[0];
  assert.match(cookie, /^session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000$/);
  const me = await res.json();
  assert.deepEqual(me.user.email, "bat@example.com");
  assert.equal(me.googleClientId, CLIENT);
  assert.equal("password" in me.user || "password_hash" in me.user, false);

  const row = await env.DB.prepare("SELECT password_hash FROM users").first();
  assert.match(row.password_hash, /^pbkdf2\$100000\$/);
  assert.equal(row.password_hash.includes("correct horse"), false);
  assert.equal((await env.DB.prepare("SELECT id FROM sessions WHERE id = ?").bind(cookie.split(";")[0].slice(8)).first()), null, "only a fingerprint of the cookie is stored");
  assert.equal((await (await b.call("/api/me")).json()).user.name, "Бат");

  const again = await browser(env).post("/api/auth/register", { name: "Other", email: "BAT@example.com", password: "another pass" });
  assert.equal(again.status, 409);
  assert.deepEqual((await again.json()).error.fields, { email: "taken" });
});

test("signing in and out", async () => {
  await b.signUp("Бат", "bat@example.com");
  const other = browser(env);
  assert.equal((await (await other.call("/api/me")).json()).user, null);
  assert.equal((await other.post("/api/auth/login", { email: "bat@example.com", password: "wrong password" })).status, 401);
  assert.equal((await other.post("/api/auth/login", { email: "nobody@example.com", password: "correct horse" })).status, 401);
  assert.equal((await other.post("/api/auth/login", { email: "BAT@example.com", password: "correct horse" })).status, 200);
  assert.equal((await (await other.call("/api/me")).json()).user.email, "bat@example.com");

  assert.equal((await other.post("/api/auth/logout", {})).status, 204);
  assert.equal((await (await other.call("/api/me")).json()).user, null);
  assert.equal((await (await b.call("/api/me")).json()).user.name, "Бат", "the other browser stays signed in");
});

test("saving recipes is per account", async () => {
  await seed({ DB: env.DB });
  const anon = browser(env);
  assert.equal((await anon.call("/api/saved/buuz", { method: "PUT" })).status, 401);
  await b.signUp("Бат", "bat@example.com");
  assert.equal((await b.call("/api/saved/buuz", { method: "PUT" })).status, 204);
  assert.equal((await b.call("/api/saved/buuz", { method: "PUT" })).status, 204, "saving twice is fine");
  assert.equal((await b.call("/api/saved/egg-ramen", { method: "PUT" })).status, 204);
  assert.equal((await b.call("/api/saved/no-such-one", { method: "PUT" })).status, 404);
  assert.deepEqual((await (await b.call("/api/me")).json()).saved, ["egg-ramen", "buuz"], "newest first");
  const other = browser(env);
  await other.signUp("Сарнай", "sarnai@example.com");
  assert.deepEqual((await (await other.call("/api/me")).json()).saved, []);
  assert.equal((await b.call("/api/saved/buuz", { method: "DELETE" })).status, 204);
  assert.deepEqual((await (await b.call("/api/me")).json()).saved, ["egg-ramen"]);
});

test("a request from another site is refused", async () => {
  const res = await b.post("/api/auth/register", { name: "Бат", email: "bat@example.com", password: "correct horse" }, { origin: "http://evil.example" });
  assert.equal(res.status, 403);
  assert.equal(await env.DB.prepare("SELECT count(*) AS n FROM users").first("n"), 0);
});

// ---------- Google ----------
const keys = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", keys.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, ...rest) => (String(url).includes("googleapis.com/oauth2/v3/certs") ? Response.json({ keys: [jwk] }) : realFetch(url, ...rest));
after(() => (globalThis.fetch = realFetch));

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const text = (obj) => b64url(new TextEncoder().encode(JSON.stringify(obj)));
async function idToken(claims = {}, signWith = keys.privateKey) {
  const head = text({ alg: "RS256", kid: "k1", typ: "JWT" });
  const body = text({ iss: "https://accounts.google.com", aud: CLIENT, sub: "g-123", email: "Sarnai@Gmail.com", email_verified: true, name: "Сарнай", exp: Math.floor(Date.now() / 1000) + 3600, ...claims });
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signWith, new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

test("Google: a new person gets an account, the same person comes back to it", async () => {
  const res = await b.post("/api/auth/google", { credential: await idToken() });
  assert.equal(res.status, 200);
  const me = await res.json();
  assert.deepEqual({ name: me.user.name, email: me.user.email }, { name: "Сарнай", email: "sarnai@gmail.com" });
  const again = await browser(env).post("/api/auth/google", { credential: await idToken({ email: "changed@gmail.com" }) });
  assert.equal((await again.json()).user.id, me.user.id, "found by Google's id, not by email");
  assert.equal(await env.DB.prepare("SELECT count(*) AS n FROM users").first("n"), 1);
});

test("Google: an email that signed up with a password becomes the Google person's, and the password stops working", async () => {
  const attacker = browser(env);
  await attacker.signUp("Someone", "sarnai@gmail.com", "attacker pass 1");
  const res = await b.post("/api/auth/google", { credential: await idToken() });
  assert.equal(res.status, 200);
  assert.equal(await env.DB.prepare("SELECT count(*) AS n FROM users").first("n"), 1, "linked, not duplicated");
  assert.equal((await (await attacker.call("/api/me")).json()).user, null, "the old sessions are gone");
  assert.equal((await browser(env).post("/api/auth/login", { email: "sarnai@gmail.com", password: "attacker pass 1" })).status, 401);
});

test("Google: forged, foreign, expired and unverified tokens are refused", async () => {
  const stranger = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])).privateKey;
  for (const credential of [
    await idToken({}, stranger),
    await idToken({ aud: "someone-else" }),
    await idToken({ iss: "https://evil.example" }),
    await idToken({ exp: Math.floor(Date.now() / 1000) - 10 }),
    await idToken({ email_verified: false }),
    "not.a.token",
    "",
  ]) {
    assert.equal((await b.post("/api/auth/google", { credential })).status, 401, String(credential).slice(0, 20));
  }
  assert.equal(await env.DB.prepare("SELECT count(*) AS n FROM users").first("n"), 0);
  assert.equal((await browser(newEnv()).post("/api/auth/google", { credential: await idToken() })).status, 401, "no client id configured: Google sign-in is off");
});

test("Google (the page went to Google and back): the token's nonce must be the one this browser made", async () => {
  const credential = await idToken({ nonce: "n-123" });
  assert.equal((await b.post("/api/auth/google", { credential })).status, 401, "no nonce sent");
  assert.equal((await b.post("/api/auth/google", { credential, nonce: "other" })).status, 401, "another nonce");
  assert.equal((await b.post("/api/auth/google", { credential: await idToken(), nonce: "n-123" })).status, 401, "a token without the nonce");
  assert.equal((await b.post("/api/auth/google", { credential, nonce: "n-123" })).status, 200);
});
