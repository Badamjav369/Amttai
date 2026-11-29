// A counter per key (an email, an address, an account) that forgets itself after a while. Used to slow down guessing
// passwords and to stop someone from filling an inbox with mail: after `max` strikes the key is locked until its time is up.
import { fail } from "./http.js";

const now = () => new Date().toISOString();

// seconds left on the lock, or 0 when `max` has not been reached
export async function lockedFor(env, key, max) {
  const row = await env.DB.prepare("SELECT count, reset_at FROM auth_attempts WHERE key = ?").bind(key).first();
  if (!row || row.reset_at <= now() || row.count < max) return 0;
  return Math.max(1, Math.ceil((Date.parse(row.reset_at) - Date.now()) / 1000));
}

// one more strike; the first one starts the clock
export async function strike(env, key, windowSeconds) {
  const at = now();
  const end = new Date(Date.now() + windowSeconds * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM auth_attempts WHERE reset_at <= ?").bind(at),
    env.DB.prepare("INSERT INTO auth_attempts (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = count + 1").bind(key, end),
  ]);
}

export const forgive = (env, key) => env.DB.prepare("DELETE FROM auth_attempts WHERE key = ?").bind(key).run();

// Locked? → the 429 answer to send. Otherwise one strike is spent on every key and null comes back.
export async function spend(env, rules) {
  for (const [key, max] of rules) {
    const wait = await lockedFor(env, key, max);
    if (wait) return tooMany(wait);
  }
  for (const [key, , seconds] of rules) await strike(env, key, seconds);
  return null;
}

export const tooMany = (wait) => {
  const res = fail(429, "too_many", "Too many tries. Wait a little and try again", { retryAfter: wait });
  res.headers.set("retry-after", String(wait));
  return res;
};

// where a request comes from (Cloudflare sets this header; locally and in tests everyone is the same address)
export const addressOf = (request) => request.headers.get("cf-connecting-ip") || "local";
