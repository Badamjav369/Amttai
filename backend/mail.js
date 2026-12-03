// Sending email. Three ways, picked by what the environment has:
//   env.MAIL_OUTBOX (an array)  tests: the message is pushed there
//   env.RESEND_API_KEY          production: sent through Resend (https://resend.com), from env.MAIL_FROM
//   neither                     `npm run dev`: the message is printed in the terminal, so the link can be clicked
// Every mail goes as plain text and as HTML (a button in the site's orange), in the person's language.
// After the domain is connected: README "Имэйл" (Resend domain, RESEND_API_KEY secret, MAIL_FROM, SITE_URL).
const TEXT = {
  mn: {
    verify: ["Имэйлээ баталгаажуулна уу", "Сайн байна уу, {name}!\n\nИмэйлээ баталгаажуулах холбоос (24 цагийн дотор):\n{link}\n\nХэрэв та бүртгүүлээгүй бол энэ имэйлийг орхиж болно."],
    reset: ["Нууц үг сэргээх", "Сайн байна уу, {name}!\n\nШинэ нууц үг тохируулах холбоос (1 цагийн дотор):\n{link}\n\nХэрэв та хүсээгүй бол энэ имэйлийг орхиж болно, нууц үг тань өөрчлөгдөхгүй."],
  },
  en: {
    verify: ["Confirm your email", "Hi {name}!\n\nConfirm your email with this link (valid for 24 hours):\n{link}\n\nIf you didn’t sign up, you can ignore this email."],
    reset: ["Reset your password", "Hi {name}!\n\nSet a new password with this link (valid for 1 hour):\n{link}\n\nIf you didn’t ask for this, ignore this email. Your password stays the same."],
  },
};

const BUTTON = { mn: { verify: "Имэйл баталгаажуулах", reset: "Шинэ нууц үг тохируулах" }, en: { verify: "Confirm email", reset: "Set a new password" } };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// the same words as the text, the link as a button; inline styles only (mail apps drop <style>)
export function mailHtml(lang, kind, text, link) {
  // the paragraphs: a greeting, the one with the link (its words lead to the button), the rest under the button
  const parts = text.split("\n\n");
  const at = parts.findIndex((x) => x.includes(link));
  const hello = parts[0];
  const lead = parts[at].replace(link, "").trim().replace(/:$/, "");
  const after = parts.slice(at + 1);
  const p = (s) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#3b2a1f">${esc(s)}</p>`;
  return `<!doctype html><html lang="${lang}"><body style="margin:0;padding:24px 12px;background:#fff6ee;font-family:Nunito,'Segoe UI',Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:20px;padding:28px">
<tr><td style="font-size:22px;font-weight:800;color:#f26b0a;padding-bottom:18px">amttai</td></tr>
<tr><td>${p(hello)}${p(lead)}
<p style="margin:8px 0 24px"><a href="${esc(link)}" style="display:inline-block;padding:13px 26px;border-radius:999px;background:#f26b0a;color:#ffffff;font-weight:800;font-size:15px;text-decoration:none">${esc(BUTTON[lang][kind])}</a></p>
${after.map((s) => `<p style="margin:0;font-size:13px;line-height:1.5;color:#8a7466">${esc(s)}</p>`).join("")}
<p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#b3a093;word-break:break-all">${esc(link)}</p></td></tr>
</table></td></tr></table></body></html>`;
}

// kind: "verify" | "reset"; lang: "mn" | "en"
export async function sendLink(env, { kind, lang, to, name, link }) {
  const lng = lang === "en" ? "en" : "mn";
  const [subject, words] = TEXT[lng][kind];
  const text = words.replace("{name}", name).replace("{link}", link);
  const message = { to, subject: `amttai — ${subject}`, text, html: mailHtml(lng, kind, text, link) };
  if (Array.isArray(env.MAIL_OUTBOX)) return void env.MAIL_OUTBOX.push({ ...message, link, kind });
  if (!env.RESEND_API_KEY) return void console.log(`\n[mail] to ${to}: ${message.subject}\n${link}\n`);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM || "amttai <onboarding@resend.dev>", to: [to], subject: message.subject, text: message.text, html: message.html }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}`);
}
