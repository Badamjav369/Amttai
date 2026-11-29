// Sending email. Three ways, picked by what the environment has:
//   env.MAIL_OUTBOX (an array)  tests: the message is pushed there
//   env.RESEND_API_KEY          production: sent through Resend (https://resend.com), from env.MAIL_FROM
//   neither                     `npm run dev`: the message is printed in the terminal, so the link can be clicked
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

// kind: "verify" | "reset"; lang: "mn" | "en"
export async function sendLink(env, { kind, lang, to, name, link }) {
  const [subject, text] = TEXT[lang === "en" ? "en" : "mn"][kind];
  const message = { to, subject: `Cookjor — ${subject}`, text: text.replace("{name}", name).replace("{link}", link) };
  if (Array.isArray(env.MAIL_OUTBOX)) return void env.MAIL_OUTBOX.push({ ...message, link, kind });
  if (!env.RESEND_API_KEY) return void console.log(`\n[mail] to ${to}: ${message.subject}\n${link}\n`);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM || "Cookjor <onboarding@resend.dev>", to: [to], subject: message.subject, text: message.text }),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}`);
}
