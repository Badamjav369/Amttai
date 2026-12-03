// Account safety: sign-in lock after wrong passwords, "forgot password" by email link, email confirmation.
import test from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser } from "./helpers.js";

const outbox = () => ({ MAIL_OUTBOX: [] });
const tokenOf = (mail) => new URL(mail.link).searchParams.get("token");

test("five wrong passwords lock sign-in for that email, even for the right password", async () => {
  const env = newEnv();
  await browser(env).signUp("Bat", "bat@example.com");
  const guest = browser(env);
  for (let i = 0; i < 5; i++) assert.equal((await guest.post("/api/auth/login", { email: "bat@example.com", password: "wrong wrong" })).status, 401);
  const locked = await guest.post("/api/auth/login", { email: "bat@example.com", password: "correct horse" });
  assert.equal(locked.status, 429);
  assert.equal((await locked.json()).error.code, "too_many");
  assert.ok(Number(locked.headers.get("retry-after")) > 0);
  // another email is not affected
  await browser(env).signUp("Dorj", "dorj@example.com");
  assert.equal((await browser(env).post("/api/auth/login", { email: "dorj@example.com", password: "correct horse" })).status, 200);
});

test("a right password clears the count of wrong ones", async () => {
  const env = newEnv();
  await browser(env).signUp("Bat", "bat@example.com");
  const guest = browser(env);
  for (let round = 0; round < 3; round++) {
    for (let i = 0; i < 4; i++) await guest.post("/api/auth/login", { email: "bat@example.com", password: "wrong wrong" });
    assert.equal((await guest.post("/api/auth/login", { email: "bat@example.com", password: "correct horse" })).status, 200);
  }
});

test("one address gets locked after 30 wrong tries across emails", async () => {
  const env = newEnv();
  const guest = browser(env);
  for (let i = 0; i < 30; i++) await guest.post("/api/auth/login", { email: `nobody${i}@example.com`, password: "wrong wrong" });
  assert.equal((await guest.post("/api/auth/login", { email: "x@example.com", password: "wrong wrong" })).status, 429);
});

test("sign-up sends a confirm link; the link confirms the email once", async () => {
  const env = newEnv(outbox());
  const bat = browser(env);
  const user = await bat.signUp("Bat", "bat@example.com", "correct horse", { confirmed: false });
  assert.equal(user.verified, false);
  assert.equal(env.MAIL_OUTBOX.length, 1);
  const [mail] = env.MAIL_OUTBOX;
  assert.equal(mail.to, "bat@example.com");
  assert.equal(mail.kind, "verify");
  assert.match(mail.link, /^http:\/\/x\/verify\?token=[A-Za-z0-9_-]{43}$/);

  const token = tokenOf(mail);
  assert.equal((await browser(env).post("/api/auth/verify", { token: "x" })).status, 400);
  assert.equal((await browser(env).post("/api/auth/verify", { token })).status, 200); // no sign-in needed: the link is the proof
  assert.equal((await browser(env).post("/api/auth/verify", { token })).status, 400); // used up
  assert.equal((await (await bat.call("/api/me")).json()).user.verified, true);
});

test("an unconfirmed email cannot add a recipe; resend is for the signed-in and limited", async () => {
  const env = newEnv(outbox());
  const bat = browser(env);
  await bat.signUp("Bat", "bat@example.com", "correct horse", { confirmed: false });
  const form = new FormData();
  form.set("data", "{}");
  const res = await bat.call("/api/recipes", { method: "POST", body: form });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error.code, "email_unverified");

  assert.equal((await browser(env).post("/api/auth/resend", {})).status, 401);
  env.MAIL_OUTBOX.length = 0;
  for (let i = 0; i < 3; i++) assert.equal((await bat.post("/api/auth/resend", {})).status, 200);
  assert.equal((await bat.post("/api/auth/resend", {})).status, 429);
  assert.equal(env.MAIL_OUTBOX.length, 3);
  // only the newest link works
  const [oldest, , newest] = env.MAIL_OUTBOX;
  assert.equal((await browser(env).post("/api/auth/verify", { token: tokenOf(oldest) })).status, 400);
  assert.equal((await browser(env).post("/api/auth/verify", { token: tokenOf(newest) })).status, 200);
  assert.equal((await bat.post("/api/auth/resend", {})).status, 200); // already confirmed: nothing to send
});

test("forgot password: link → new password, old sessions end, lock is cleared", async () => {
  const env = newEnv(outbox());
  const bat = browser(env);
  await bat.signUp("Bat", "bat@example.com", "correct horse");
  env.MAIL_OUTBOX.length = 0;

  // an unknown email looks the same and sends nothing
  const unknown = await browser(env).post("/api/auth/forgot", { email: "nobody@example.com" });
  assert.equal(unknown.status, 200);
  assert.equal(env.MAIL_OUTBOX.length, 0);
  assert.equal((await browser(env).post("/api/auth/forgot", { email: "not an email" })).status, 400);

  for (let i = 0; i < 5; i++) await browser(env).post("/api/auth/login", { email: "bat@example.com", password: "wrong wrong" });
  assert.equal((await browser(env).post("/api/auth/forgot", { email: "bat@example.com", lang: "en" })).status, 200);
  assert.equal(env.MAIL_OUTBOX.length, 1);
  const [mail] = env.MAIL_OUTBOX;
  assert.equal(mail.kind, "reset");
  assert.match(mail.subject, /Reset/);
  const token = tokenOf(mail);

  const phone = browser(env);
  assert.equal((await phone.post("/api/auth/reset", { token, password: "short" })).status, 400); // a bad password keeps the link alive
  const done = await phone.post("/api/auth/reset", { token, password: "brand new pass" });
  assert.equal(done.status, 200);
  assert.equal((await done.json()).user.email, "bat@example.com");
  assert.equal((await (await phone.call("/api/me")).json()).user.email, "bat@example.com"); // signed in here
  assert.equal((await (await bat.call("/api/me")).json()).user, null); // the old browser was signed out
  assert.equal((await browser(env).post("/api/auth/reset", { token, password: "another pass 1" })).status, 400); // one use

  const again = browser(env);
  assert.equal((await again.post("/api/auth/login", { email: "bat@example.com", password: "correct horse" })).status, 401);
  assert.equal((await again.post("/api/auth/login", { email: "bat@example.com", password: "brand new pass" })).status, 200);
});

test("forgot password is limited per email", async () => {
  const env = newEnv(outbox());
  await browser(env).signUp("Bat", "bat@example.com");
  env.MAIL_OUTBOX.length = 0;
  const guest = browser(env);
  for (let i = 0; i < 3; i++) assert.equal((await guest.post("/api/auth/forgot", { email: "bat@example.com" })).status, 200);
  const res = await guest.post("/api/auth/forgot", { email: "bat@example.com" });
  assert.equal(res.status, 429);
  assert.equal(env.MAIL_OUTBOX.length, 3);
});

test("a reset link also confirms the email", async () => {
  const env = newEnv(outbox());
  const bat = browser(env);
  await bat.signUp("Bat", "bat@example.com", "correct horse", { confirmed: false });
  env.MAIL_OUTBOX.length = 0;
  await browser(env).post("/api/auth/forgot", { email: "bat@example.com" });
  const phone = browser(env);
  const done = await phone.post("/api/auth/reset", { token: tokenOf(env.MAIL_OUTBOX[0]), password: "brand new pass" });
  assert.equal((await done.json()).user.verified, true);
});

test("one person can add only so many recipes and pictures in an hour", async () => {
  const env = newEnv();
  const cook = browser(env);
  await cook.signUp("Тогооч", "busy@example.com");
  const empty = () => {
    const f = new FormData();
    f.set("data", "{}");
    return f;
  };
  for (let i = 0; i < 10; i++) assert.equal((await cook.call("/api/recipes", { method: "POST", body: empty() })).status, 400);
  assert.equal((await cook.call("/api/recipes", { method: "POST", body: empty() })).status, 429, "the 11th recipe in an hour waits");
  for (let i = 0; i < 20; i++) await cook.call("/api/me/photo", { method: "PUT", body: new FormData() });
  assert.equal((await cook.call("/api/me/photo", { method: "PUT", body: new FormData() })).status, 429, "the 21st picture in an hour waits");
});
