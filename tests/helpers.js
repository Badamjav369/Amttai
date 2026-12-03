// Shared by the Worker tests: a fresh in-memory database and photo store, a way to call the Worker like a browser
// (cookies kept per person), and a person who is already signed up.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import worker from "../backend/index.js";
import { openD1, openR2 } from "../scripts/local-bindings.mjs";
import { fileURLToPath } from "node:url"; // a real path on Windows too (URL.pathname is "/D:/…%20…")

export const newEnv = (extra = {}) => ({
  DB: openD1(":memory:", fileURLToPath(new URL("../db/migrations", import.meta.url))),
  MEDIA: openR2(mkdtempSync(join(tmpdir(), "r2-"))),
  ...extra,
});

export const waits = [];
const ctx = { waitUntil: (p) => waits.push(p) };

// one browser: remembers the cookie the Worker sets
export function browser(env) {
  let cookie = "";
  const call = async (path, init = {}) => {
    const headers = { ...(init.headers || {}) };
    if (cookie) headers.cookie = cookie;
    const res = await worker.fetch(new Request(`http://x${path}`, { ...init, headers }), env, ctx);
    const set = res.headers.getSetCookie?.()[0];
    if (set) cookie = set.startsWith("session=;") ? "" : set.split(";")[0];
    return res;
  };
  const post = (path, data, headers = {}) => call(path, { method: "POST", body: JSON.stringify(data), headers: { "content-type": "application/json", ...headers } });
  // confirmed: false leaves the email unconfirmed (the way a real sign-up starts)
  const signUp = async (name, email, password = "correct horse", { confirmed = true } = {}) => {
    const res = await post("/api/auth/register", { name, email, password });
    if (res.status !== 201) throw new Error(`sign up failed: ${res.status}`);
    const { user } = await res.json();
    if (!confirmed) return user;
    await env.DB.prepare("UPDATE users SET email_verified_at = created_at WHERE id = ?").bind(user.id).run();
    return { ...user, verified: true };
  };
  return { call, post, signUp, get cookie() { return cookie; } };
}
