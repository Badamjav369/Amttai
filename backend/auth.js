// Accounts: sign up and sign in with an email and password, or with Google; sign out; who am I.
//   · a password is kept only as PBKDF2-SHA256 (random salt, 100 000 rounds, the most Workers allow)
//   · a signed-in browser holds a random secret in an HttpOnly cookie; D1 keeps only its SHA-256 (sessions.id)
//   · a new account must confirm its email (a link, backend/recovery.js) before it can add recipes; Google has done it already
//   · failed sign-ins are counted per email and per address (backend/limits.js); too many → 429 for a while
//   · Google: the browser gets an ID token from Google's button and sends it here; it is checked against Google's
//     public keys (signature, audience = GOOGLE_CLIENT_ID, issuer, expiry, verified email)
import { json, fail, sha256 } from "./http.js";
import { lockedFor, strike, forgive, spend, tooMany, addressOf } from "./limits.js";
import { mailLink } from "./email-links.js";

const COOKIE = "session";
const SESSION_DAYS = 30;
const ROUNDS = 100_000;
const GOOGLE_KEYS = "https://www.googleapis.com/oauth2/v3/certs";
export const LIMITS = { name: [1, 40], email: 254, password: [8, 128] };

const encoder = new TextEncoder();
const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const toB64Url = (bytes) => toB64(bytes).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

// ---------- passwords ----------
async function derive(password, salt, rounds) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  return toB64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: rounds }, key, 256));
}
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ROUNDS}$${toB64(salt)}$${await derive(password, salt, ROUNDS)}`;
}
// same time whether or not the account exists (an unknown email is checked against a throw-away hash)
let spare;
export async function passwordMatches(password, stored) {
  const [kind, rounds, salt, hash] = (stored ?? (await (spare ??= hashPassword("spare")))).split("$");
  const again = await derive(password, fromB64(salt), Number(rounds));
  let diff = stored ? again.length ^ hash.length : 1;
  for (let i = 0; i < again.length; i++) diff |= again.charCodeAt(i) ^ (hash.charCodeAt(i) || 0);
  return kind === "pbkdf2" && stored != null && diff === 0;
}

// ---------- the form's own checks (the browser shows them next to each field) ----------
const clean = (v) => (typeof v === "string" ? v.trim() : "");
export function checkEmail(raw) {
  const email = clean(raw).toLowerCase();
  if (!email) return { error: "required" };
  if (email.length > LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "invalid" };
  return { value: email };
}
export function checkName(raw) {
  const name = clean(raw);
  if (!name) return { error: "required" };
  return [...name].length > LIMITS.name[1] ? { error: "too_long" } : { value: name };
}
export function checkNewPassword(raw) {
  if (typeof raw !== "string" || !raw) return { error: "required" };
  if (raw.length < LIMITS.password[0]) return { error: "too_short" };
  return raw.length > LIMITS.password[1] ? { error: "too_long" } : { value: raw };
}

export async function body(request) {
  if (!(request.headers.get("content-type") || "").startsWith("application/json")) return null;
  if (Number(request.headers.get("content-length") || 0) > 8192) return null;
  try {
    const data = await request.json();
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}
export const badBody = () => fail(400, "bad_json", "Send the form as JSON");

// ---------- sessions ----------
const cookieOf = (request) => /(?:^|;\s*)session=([A-Za-z0-9_-]{43})(?:;|$)/.exec(request.headers.get("cookie") || "")?.[1] ?? null;
const setCookie = (request, value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;

export async function startSession(request, env, userId) {
  const token = toB64Url(crypto.getRandomValues(new Uint8Array(32)));
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(new Date().toISOString()),
    env.DB.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").bind(await sha256(token), userId, expires),
  ]);
  return setCookie(request, token, SESSION_DAYS * 86400);
}

// the signed-in person, or null
export async function currentUser(request, env) {
  const token = cookieOf(request);
  if (!token) return null;
  return env.DB.prepare("SELECT u.id, u.name, u.email, u.photo, u.cover, u.email_verified_at, u.password_hash IS NOT NULL AS has_password FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?")
    .bind(await sha256(token), new Date().toISOString())
    .first();
}

// what the browser needs to know about the person: who, what they saved, what they added
// (a person as the browser sees them: never the password hash or the R2 key)
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, photo: u.photo || null, cover: u.cover || null, hasPassword: Boolean(u.has_password), verified: Boolean(u.email_verified_at) });
export async function me(env, user) {
  const base = { googleClientId: env.GOOGLE_CLIENT_ID || null };
  if (!user) return { user: null, saved: [], mine: [], following: [], ...base };
  const [saved, mine, following] = await env.DB.batch([
    env.DB.prepare("SELECT recipe_id FROM saved_recipes WHERE user_id = ? ORDER BY created_at DESC, rowid DESC").bind(user.id),
    env.DB.prepare("SELECT id FROM recipes WHERE user_id = ? ORDER BY created_at DESC").bind(user.id),
    env.DB.prepare("SELECT followee_id FROM follows WHERE follower_id = ? ORDER BY created_at DESC, rowid DESC").bind(user.id),
  ]);
  return { user: publicUser(user), saved: saved.results.map((r) => r.recipe_id), mine: mine.results.map((r) => r.id), following: following.results.map((r) => r.followee_id), ...base };
}
export const signedIn = async (request, env, userId, status = 200) =>
  json(await me(env, await env.DB.prepare("SELECT id, name, email, photo, cover, email_verified_at, password_hash IS NOT NULL AS has_password FROM users WHERE id = ?").bind(userId).first()), status, {
    "set-cookie": await startSession(request, env, userId),
  });

// ---------- routes ----------
export async function getMe(request, env) {
  return json(await me(env, await currentUser(request, env)));
}

export const langOf = (input) => (input?.lang === "en" ? "en" : "mn");

export async function register(request, env, ctx) {
  const input = await body(request);
  if (!input) return badBody();
  const slow = await spend(env, [[`register:ip:${addressOf(request)}`, 20, 3600]]);
  if (slow) return slow;
  const name = checkName(input.name);
  const email = checkEmail(input.email);
  const password = checkNewPassword(input.password);
  const errors = Object.fromEntries(Object.entries({ name, email, password }).filter(([, c]) => c.error).map(([k, c]) => [k, c.error]));
  if (Object.keys(errors).length) return fail(400, "invalid", "Some fields need fixing", { fields: errors });
  if (await env.DB.prepare("SELECT 1 AS x FROM users WHERE email = ?").bind(email.value).first()) return fail(409, "email_taken", "This email is already registered", { fields: { email: "taken" } });
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO users (id, name, email, password_hash) VALUES (?, ?, ?, ?)").bind(id, name.value, email.value, await hashPassword(password.value)).run();
  await mailLink(request, env, ctx, { id, name: name.value, email: email.value }, "verify", langOf(input));
  return signedIn(request, env, id, 201);
}

export async function login(request, env) {
  const input = await body(request);
  if (!input) return badBody();
  const email = checkEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  // 5 wrong tries on one email, or 30 from one address, lock sign-in for 15 minutes (even the right password waits)
  const rules = [[`login:ip:${addressOf(request)}`, 30, 900], ...(email.value ? [[`login:email:${email.value}`, 5, 900]] : [])];
  for (const [key, max] of rules) {
    const wait = await lockedFor(env, key, max);
    if (wait) return tooMany(wait);
  }
  const user = email.value ? await env.DB.prepare("SELECT id, password_hash FROM users WHERE email = ?").bind(email.value).first() : null;
  const ok = await passwordMatches(password.slice(0, LIMITS.password[1]), user?.password_hash ?? null);
  if (!user || !ok) {
    for (const [key, , seconds] of rules) await strike(env, key, seconds);
    return fail(401, "bad_credentials", "Wrong email or password");
  }
  await forgive(env, rules[1][0]);
  return signedIn(request, env, user.id);
}

export async function logout(request, env) {
  const token = cookieOf(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(await sha256(token)).run();
  return json(null, 204, { "set-cookie": setCookie(request, "", 0) });
}

// ---------- Google ----------
let keys = { at: 0, list: [] };
async function googleKeys() {
  if (Date.now() - keys.at > 3600e3) {
    const res = await fetch(GOOGLE_KEYS);
    if (!res.ok) throw new Error("Google keys unavailable");
    keys = { at: Date.now(), list: (await res.json()).keys };
  }
  return keys.list;
}

// the claims of a genuine Google ID token for this site, or null
export async function verifyGoogleToken(token, clientId) {
  try {
    const [head, claims, signature] = String(token).split(".");
    if (!signature || !clientId) return null;
    const header = JSON.parse(new TextDecoder().decode(fromB64(head)));
    const jwk = header.alg === "RS256" && (await googleKeys()).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, fromB64(signature), encoder.encode(`${head}.${claims}`)))) return null;
    const c = JSON.parse(new TextDecoder().decode(fromB64(claims)));
    const issuer = c.iss === "https://accounts.google.com" || c.iss === "accounts.google.com";
    if (!issuer || c.aud !== clientId || !(c.exp * 1000 > Date.now())) return null;
    if (typeof c.sub !== "string" || typeof c.email !== "string" || c.email_verified !== true) return null;
    return c;
  } catch {
    return null;
  }
}

export async function google(request, env) {
  const input = await body(request);
  if (!input) return badBody();
  const claims = await verifyGoogleToken(input.credential, env.GOOGLE_CLIENT_ID);
  if (!claims) return fail(401, "bad_google", "Google sign-in could not be verified");
  // the page that went to Google made a nonce; the token must carry the same one (a token taken from elsewhere does not)
  if ((claims.nonce ?? null) !== (typeof input.nonce === "string" ? input.nonce : null)) return fail(401, "bad_google", "Google sign-in could not be verified");
  const email = claims.email.toLowerCase();

  let user = await env.DB.prepare("SELECT id FROM users WHERE google_id = ?").bind(claims.sub).first();
  if (!user) {
    user = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (user) {
      // the same email already signed up with a password: Google has verified the owner, so the account is
      // theirs from now on. The old password (anyone could have typed their email) and old sessions are dropped.
      await env.DB.batch([
        env.DB.prepare("UPDATE users SET google_id = ?, password_hash = NULL, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?").bind(claims.sub, new Date().toISOString(), user.id),
        env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
        env.DB.prepare("DELETE FROM email_tokens WHERE user_id = ?").bind(user.id),
      ]);
    } else {
      const name = checkName(claims.name || email.split("@")[0]);
      user = { id: crypto.randomUUID() };
      await env.DB.prepare("INSERT INTO users (id, name, email, google_id, email_verified_at) VALUES (?, ?, ?, ?, ?)").bind(user.id, name.value ?? email.split("@")[0].slice(0, LIMITS.name[1]), email, claims.sub, new Date().toISOString()).run();
    }
  }
  return signedIn(request, env, user.id);
}
