// The one-time links sent by email ("confirm your email", "set a new password"). The link holds a random token;
// D1 keeps only its SHA-256 (email_tokens.id), so a copy of the database cannot be used to open a link.
import { sha256 } from "./http.js";
import { sendLink } from "./mail.js";

const HOURS = { verify: 24, reset: 1 };
const PAGE = { verify: "verify", reset: "reset" };
const SHAPE = /^[A-Za-z0-9_-]{43}$/;

const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

// A new link for this person; an older link of the same kind stops working.
export async function mailLink(request, env, ctx, user, kind, lang) {
  const token = newToken();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM email_tokens WHERE user_id = ? AND kind = ?").bind(user.id, kind),
    env.DB.prepare("INSERT INTO email_tokens (id, user_id, kind, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), user.id, kind, new Date(Date.now() + HOURS[kind] * 3600e3).toISOString()),
  ]);
  // SITE_URL (wrangler.jsonc vars): the domain people know, whichever address the request came to
  const link = `${env.SITE_URL || new URL(request.url).origin}/${PAGE[kind]}?token=${token}`;
  // a mail that cannot be sent is logged, not shown: the person can ask for another
  const job = sendLink(env, { kind, lang, to: user.email, name: user.name, link }).catch((err) => console.error(err));
  if (ctx) ctx.waitUntil(job);
  else await job;
}

// the person this link belongs to (and the link is used up), or null when it is wrong, used or too old
export async function takeToken(env, token, kind) {
  if (typeof token !== "string" || !SHAPE.test(token)) return null;
  const id = await sha256(token);
  const row = await env.DB.prepare("SELECT user_id, expires_at FROM email_tokens WHERE id = ? AND kind = ?").bind(id, kind).first();
  if (!row) return null;
  await env.DB.prepare("DELETE FROM email_tokens WHERE id = ?").bind(id).run();
  return row.expires_at > new Date().toISOString() ? row.user_id : null;
}
