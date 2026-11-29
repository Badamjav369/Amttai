// Email links: confirm an email, and set a new password after forgetting it.
//   POST /api/auth/forgot  { email, lang }      mails a reset link (the answer is the same whether or not the email is known)
//   POST /api/auth/reset   { token, password }  sets the new password, ends every session, signs this browser in
//   POST /api/auth/verify  { token }            confirms the email the link was sent to
//   POST /api/auth/resend  { lang }             a new confirm link for the signed-in person
import { json, fail } from "./http.js";
import { body, badBody, checkEmail, checkNewPassword, hashPassword, currentUser, signedIn, langOf } from "./auth.js";
import { spend, addressOf, forgive } from "./limits.js";
import { mailLink, takeToken } from "./email-links.js";

const badLink = () => fail(400, "bad_link", "This link is not valid any more");

export async function forgot(request, env, ctx) {
  const input = await body(request);
  if (!input) return badBody();
  const email = checkEmail(input.email);
  if (email.error) return fail(400, "invalid", "Some fields need fixing", { fields: { email: email.error } });
  const slow = await spend(env, [[`forgot:email:${email.value}`, 3, 3600], [`forgot:ip:${addressOf(request)}`, 10, 3600]]);
  if (slow) return slow;
  const user = await env.DB.prepare("SELECT id, name, email FROM users WHERE email = ?").bind(email.value).first();
  if (user) await mailLink(request, env, ctx, user, "reset", langOf(input));
  return json({ sent: true });
}

export async function reset(request, env) {
  const input = await body(request);
  if (!input) return badBody();
  const password = checkNewPassword(input.password);
  if (password.error) return fail(400, "invalid", "Some fields need fixing", { fields: { password: password.error } });
  const userId = await takeToken(env, input.token, "reset");
  if (!userId) return badLink();
  const user = await env.DB.prepare("SELECT email FROM users WHERE id = ?").bind(userId).first();
  await env.DB.batch([
    // the link came to this inbox, so the email is confirmed too
    env.DB.prepare("UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?").bind(await hashPassword(password.value), new Date().toISOString(), userId),
    env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    env.DB.prepare("DELETE FROM email_tokens WHERE user_id = ?").bind(userId),
  ]);
  await forgive(env, `login:email:${user.email}`);
  return signedIn(request, env, userId);
}

export async function verify(request, env) {
  const input = await body(request);
  if (!input) return badBody();
  const userId = await takeToken(env, input.token, "verify");
  if (!userId) return badLink();
  await env.DB.prepare("UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?").bind(new Date().toISOString(), userId).run();
  return json({ verified: true });
}

export async function resend(request, env, ctx) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  const input = (await body(request)) ?? {};
  if (user.email_verified_at) return json({ sent: false });
  const slow = await spend(env, [[`resend:user:${user.id}`, 3, 3600]]);
  if (slow) return slow;
  await mailLink(request, env, ctx, user, "verify", langOf(input));
  return json({ sent: true });
}
