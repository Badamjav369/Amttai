// Your own account: change the name, change the password, add or remove your photo and your cover picture. All need
// a signed-in person.
// Every answer is the same `me` the browser gets from GET /api/me, so it can show the change at once.
import { json, fail } from "./http.js";
import { currentUser, checkName, checkNewPassword, passwordMatches, hashPassword, body, badBody, startSession, me, LIMITS } from "./auth.js";
import { MEDIA_PREFIX, newMediaKey, sniffImage } from "./media.js";
import { reviewPhotoKeys } from "./feedback.js";
import { spend } from "./limits.js";

const PHOTO_BYTES = 5 * 1024 * 1024;
const unauthorized = () => fail(401, "unauthorized", "Sign in first");

// PATCH /api/me  { name }  (the name on the recipes they added follows)
export async function updateProfile(request, env) {
  const user = await currentUser(request, env);
  if (!user) return unauthorized();
  const input = await body(request);
  if (!input) return badBody();
  const name = checkName(input.name);
  if (name.error) return fail(400, "invalid", "Some fields need fixing", { fields: { name: name.error } });
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name.value, user.id),
    env.DB.prepare("UPDATE recipes SET author = ? WHERE user_id = ?").bind(name.value, user.id),
  ]);
  return json(await me(env, { ...user, name: name.value }));
}

// POST /api/me/password  { current, next }  — every session is ended, this browser gets a new one.
// (An account that signed up with Google has no password yet: it can set one without a current one.)
export async function changePassword(request, env) {
  const user = await currentUser(request, env);
  if (!user) return unauthorized();
  const input = await body(request);
  if (!input) return badBody();
  const next = checkNewPassword(input.next);
  if (next.error) return fail(400, "invalid", "Some fields need fixing", { fields: { next: next.error } });
  const row = await env.DB.prepare("SELECT password_hash FROM users WHERE id = ?").bind(user.id).first();
  if (row.password_hash) {
    const current = typeof input.current === "string" ? input.current.slice(0, LIMITS.password[1]) : "";
    if (!(await passwordMatches(current, row.password_hash))) return fail(400, "bad_password", "The current password is wrong", { fields: { current: "wrong" } });
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(next.value), user.id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
  ]);
  return json(await me(env, { ...user, has_password: 1 }), 200, { "set-cookie": await startSession(request, env, user.id) });
}

// The two pictures of a profile: the photo (round) and the cover (the wide one at the top). Same rules for both.
const PICTURES = {
  photo: { url: "photo", key: "media_key", field: "photo", name: "photo" },
  cover: { url: "cover", key: "cover_key", field: "cover", name: "cover picture" },
};

// PUT /api/me/photo, PUT /api/me/cover  multipart "photo" / "cover": a real image (checked by its first bytes),
// ≤ 5 MB, under a random key; the old one is deleted
export async function setPicture(request, env, ctx, kind) {
  const { url, key: keyColumn, field, name } = PICTURES[kind];
  const user = await currentUser(request, env);
  if (!user) return unauthorized();
  const slow = await spend(env, [[`picture:user:${user.id}`, 20, 3600]]); // photo and cover together
  if (slow) return slow;
  if (!(request.headers.get("content-type") || "").startsWith("multipart/form-data")) return fail(415, "unsupported_type", `Send the ${name} as multipart/form-data`);
  if (Number(request.headers.get("content-length") || 0) > PHOTO_BYTES + 64 * 1024) return fail(413, "too_large", `The ${name} is larger than 5 MB`, { fields: { [field]: "photo_size" } });
  let file;
  try {
    file = (await request.formData()).get(field);
  } catch {
    return fail(400, "bad_form", "Could not read the form");
  }
  if (!file || typeof file !== "object" || !file.size) return fail(400, "invalid", `Choose a ${name}`, { fields: { [field]: "required" } });
  if (file.size > PHOTO_BYTES) return fail(413, "too_large", `The ${name} is larger than 5 MB`, { fields: { [field]: "photo_size" } });
  const bytes = await file.arrayBuffer();
  const contentType = sniffImage(bytes);
  if (!contentType) return fail(415, "unsupported_type", `The ${name} must be JPEG, PNG, WebP or AVIF`, { fields: { [field]: "photo_type" } });
  if (!env.MEDIA) return fail(503, "media_missing", "Photo storage is not connected");

  const key = newMediaKey(user.id);
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType, cacheControl: "public, max-age=31536000, immutable" } });
  const old = await env.DB.prepare(`SELECT ${keyColumn} AS k FROM users WHERE id = ?`).bind(user.id).first();
  await env.DB.prepare(`UPDATE users SET ${url} = ?, ${keyColumn} = ? WHERE id = ?`).bind(MEDIA_PREFIX + key, key, user.id).run();
  if (old?.k) ctx.waitUntil(env.MEDIA.delete(old.k));
  return json(await me(env, { ...user, [url]: MEDIA_PREFIX + key }));
}

// DELETE /api/me/photo, DELETE /api/me/cover
export async function removePicture(request, env, ctx, kind) {
  const { url, key: keyColumn } = PICTURES[kind];
  const user = await currentUser(request, env);
  if (!user) return unauthorized();
  const old = await env.DB.prepare(`SELECT ${keyColumn} AS k FROM users WHERE id = ?`).bind(user.id).first();
  await env.DB.prepare(`UPDATE users SET ${url} = NULL, ${keyColumn} = NULL WHERE id = ?`).bind(user.id).run();
  if (old?.k && env.MEDIA) ctx.waitUntil(env.MEDIA.delete(old.k));
  return json(await me(env, { ...user, [url]: null }));
}

// DELETE /api/me  { current } (or { email } for an account that has no password: Google) — the account goes for good:
// sessions, saved recipes, ratings and their photos, the profile photo and cover. The recipes they added stay, with no name on them.
export async function deleteAccount(request, env, ctx) {
  const user = await currentUser(request, env);
  if (!user) return unauthorized();
  const input = (await body(request)) ?? {};
  const row = await env.DB.prepare("SELECT password_hash, media_key, cover_key FROM users WHERE id = ?").bind(user.id).first();
  if (row.password_hash) {
    const current = typeof input.current === "string" ? input.current.slice(0, LIMITS.password[1]) : "";
    if (!(await passwordMatches(current, row.password_hash))) return fail(400, "bad_password", "The password is wrong", { fields: { current: "wrong" } });
  } else if (typeof input.email !== "string" || input.email.trim().toLowerCase() !== user.email) {
    return fail(400, "bad_email", "Type your email to confirm", { fields: { email: "wrong" } });
  }
  const reviewPhotos = await reviewPhotoKeys(env, "user_id", user.id); // read before the rows go with the account
  await env.DB.batch([
    env.DB.prepare("UPDATE recipes SET author = NULL WHERE user_id = ?").bind(user.id),
    env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
  ]);
  for (const key of [row.media_key, row.cover_key, ...reviewPhotos]) if (key && env.MEDIA) ctx.waitUntil(env.MEDIA.delete(key));
  return json(null, 204, { "set-cookie": "session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" + (new URL(request.url).protocol === "https:" ? "; Secure" : "") });
}
