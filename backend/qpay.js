// QPay (https://qpay.mn, merchant API v2): an invoice for an order, and asking whether it has been paid.
// Settings (wrangler.jsonc vars + secrets; .dev.vars locally):
//   QPAY_USERNAME, QPAY_PASSWORD   secrets from QPay (`npx wrangler secret put QPAY_PASSWORD`)
//   QPAY_INVOICE_CODE              the merchant's invoice code from QPay
//   QPAY_BASE_URL                  optional: https://merchant-sandbox.qpay.mn to try it, production by default
// QPay's callback is not signed, so it is never believed by itself: whoever calls, the answer comes from asking QPay.
const PRODUCTION = "https://merchant.qpay.mn";
const base = (env) => (env.QPAY_BASE_URL || PRODUCTION).replace(/\/+$/, "");

export const qpayReady = (env) => Boolean(env.QPAY_USERNAME && env.QPAY_PASSWORD && env.QPAY_INVOICE_CODE);

// the access token lives about 10 minutes: kept and reused inside this Worker until shortly before it runs out
let cached = null;
async function token(env) {
  const key = `${base(env)}|${env.QPAY_USERNAME}|${env.QPAY_PASSWORD}`;
  if (cached?.key === key && cached.until > Date.now()) return cached.token;
  const res = await fetch(`${base(env)}/v2/auth/token`, { method: "POST", headers: { authorization: `Basic ${btoa(`${env.QPAY_USERNAME}:${env.QPAY_PASSWORD}`)}` } });
  if (!res.ok) throw new Error(`QPay token: ${res.status}`);
  const body = await res.json();
  if (typeof body.access_token !== "string") throw new Error("QPay token: no access_token");
  cached = { key, token: body.access_token, until: Date.now() + (Math.max(60, Number(body.expires_in) || 600) - 30) * 1000 };
  return cached.token;
}

async function call(env, path, data) {
  const res = await fetch(`${base(env)}${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${await token(env)}`, "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  if (res.status === 401) cached = null; // a token QPay no longer takes: the next call gets a new one
  if (!res.ok) throw new Error(`QPay ${path}: ${res.status}`);
  return res.json();
}

const https = (s) => typeof s === "string" && /^https:\/\//.test(s);

// a new invoice → { invoiceId, qr (base64 PNG), link (QPay's page), apps: [{ name, logo, link }] (bank apps on a phone) }
export async function createInvoice(env, { orderId, amount, description, callbackUrl }) {
  const body = await call(env, "/v2/invoice", {
    invoice_code: env.QPAY_INVOICE_CODE,
    sender_invoice_no: orderId,
    invoice_receiver_code: "terminal",
    invoice_description: description,
    amount,
    callback_url: callbackUrl,
  });
  if (typeof body.invoice_id !== "string") throw new Error("QPay invoice: no invoice_id");
  return {
    invoiceId: body.invoice_id,
    qr: typeof body.qr_image === "string" && /^[A-Za-z0-9+/=]+$/.test(body.qr_image) ? body.qr_image : null,
    link: https(body.qPay_shortUrl) ? body.qPay_shortUrl : null,
    apps: (Array.isArray(body.urls) ? body.urls : [])
      .filter((u) => typeof u?.name === "string" && typeof u.link === "string" && !/^(javascript|data):/i.test(u.link))
      .map((u) => ({ name: u.name.slice(0, 60), logo: https(u.logo) ? u.logo : null, link: u.link })),
  };
}

// how much of this invoice has been paid, in ₮
export async function paidAmount(env, invoiceId) {
  const body = await call(env, "/v2/payment/check", { object_type: "INVOICE", object_id: invoiceId, offset: { page_number: 1, page_limit: 100 } });
  const rows = Array.isArray(body.rows) ? body.rows : [];
  return rows.filter((r) => r?.payment_status === "PAID").reduce((sum, r) => sum + (Number(r.payment_amount) || 0), 0);
}
