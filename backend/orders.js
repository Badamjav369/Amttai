// Paid places (db keys: spotlight = "VIP", vip = "Онцлох"). The price and the days are the server's (PLANS); a paid
// order sets recipes.promo / promo_until. Two ways to pay, picked by the settings:
//   QPay (backend/qpay.js, when QPAY_* are set)   the order gets a QPay invoice: a QR and bank app links
//   PAY_MODE=test (`npm run dev`)                  "Pay" pays at once, so the whole flow can be tried without money
//   POST /api/recipes/:id/order   the owner asks for a place → { order, pay: "qpay" | "test", invoice? }
//   POST /api/orders/:id/pay      test: pays · QPay: asks QPay whether it is paid → { order } (status pending | paid)
//   GET|POST /api/pay/qpay?order= QPay's callback after a payment; checked with QPay, never believed by itself
import { PLANS, SPOTLIGHT_SLOTS, FEATURED_SLOTS, PER_PERSON, notReady } from "../frontend/js/core/promo.js";
import { json, fail } from "./http.js";
import { currentUser } from "./auth.js";
import { spend } from "./limits.js";
import { qpayReady, createInvoice, paidAmount } from "./qpay.js";

const DAY = 86400000;
const publicOrder = (o) => ({ id: o.id, plan: o.plan, days: o.days, amount: o.amount, status: o.status });
const readJSON = (request) => request.json().catch(() => null);
const payMode = (env) => (env.PAY_MODE === "test" ? "test" : qpayReady(env) ? "qpay" : null);
const NAME = { spotlight: "VIP", vip: "Онцлох" };

// the order's QPay invoice: the one it already has, or a new one (kept on the order)
async function invoiceOf(request, env, order) {
  if (order.invoice) return JSON.parse(order.invoice);
  const site = env.SITE_URL || new URL(request.url).origin;
  const made = await createInvoice(env, {
    orderId: order.id,
    amount: order.amount,
    description: `amttai ${NAME[order.plan]} ${order.days} хоног`,
    callbackUrl: `${site}/api/pay/qpay?order=${order.id}`,
  });
  const invoice = { qr: made.qr, link: made.link, apps: made.apps };
  await env.DB.prepare("UPDATE orders SET invoice_id = ?, invoice = ? WHERE id = ?").bind(made.invoiceId, JSON.stringify(invoice), order.id).run();
  return invoice;
}
// the answer to "I want this place": the order, how to pay it, and for QPay its invoice
async function answer(request, env, order, status = 200) {
  const pay = payMode(env);
  if (pay !== "qpay") return json({ order: publicOrder(order), pay }, status);
  try {
    return json({ order: publicOrder(order), pay, invoice: await invoiceOf(request, env, order) }, status);
  } catch (err) {
    console.error(err);
    return fail(502, "pay_failed", "Could not reach QPay. Try again");
  }
}

export async function createOrder(request, env, id) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  if (!payMode(env)) return fail(501, "not_configured", "Payments are not open yet");
  const recipe = await env.DB.prepare("SELECT user_id, promo, promo_until, photo, rating, rating_count FROM recipes WHERE id = ?").bind(id).first();
  if (!recipe) return fail(404, "not_found", "No such recipe");
  if (recipe.user_id !== user.id) return fail(403, "forbidden", "Only the person who added this recipe can do this");
  const body = await readJSON(request);
  const plan = typeof body?.plan === "string" && Object.hasOwn(PLANS, body.plan) ? body.plan : null;
  if (!plan) return fail(400, "invalid", "Choose a place", { fields: { plan: "invalid" } });

  const now = new Date().toISOString();
  const running = recipe.promo && recipe.promo_until > now ? recipe.promo : null;
  if (running === "spotlight" && plan === "vip") return fail(409, "already_featured", "This recipe is already featured");
  if (running !== plan) {
    // only a good recipe: a photo, rated by enough people, well on average
    const why = notReady({ photo: recipe.photo, rating: recipe.rating, ratingCount: recipe.rating_count });
    if (why) return fail(409, "not_ready", "Only a recipe with a photo and good ratings can have this place", { reason: why });
    const taken = await env.DB.prepare("SELECT COUNT(*) AS n FROM recipes WHERE promo = ? AND promo_until > ?").bind(plan, now).first("n");
    if (taken >= (plan === "spotlight" ? SPOTLIGHT_SLOTS : FEATURED_SLOTS)) return fail(409, "full", "All these places are taken");
    const mine = await env.DB.prepare("SELECT COUNT(*) AS n FROM recipes WHERE user_id = ? AND promo = ? AND promo_until > ? AND id != ?").bind(user.id, plan, now, id).first("n");
    if (mine >= PER_PERSON[plan]) return fail(409, "limit", "You already hold as many of these places as one person can");
  }

  const waiting = await env.DB.prepare("SELECT * FROM orders WHERE recipe_id = ? AND user_id = ? AND plan = ? AND status = 'pending'").bind(id, user.id, plan).first();
  if (waiting) return answer(request, env, waiting);
  const slow = await spend(env, [[`order:user:${user.id}`, 10, 3600]]);
  if (slow) return slow;

  const order = { id: crypto.randomUUID(), plan, days: PLANS[plan].days, amount: PLANS[plan].price, status: "pending" };
  await env.DB.prepare("INSERT INTO orders (id, recipe_id, user_id, plan, days, amount) VALUES (?, ?, ?, ?, ?, ?)").bind(order.id, id, user.id, plan, order.days, order.amount).run();
  return answer(request, env, order, 201);
}

// the money has arrived: switch the place on (once; a second call for the same order changes nothing)
export async function settle(env, orderId) {
  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
  if (!order) return null;
  const at = new Date().toISOString();
  const claimed = await env.DB.prepare("UPDATE orders SET status = 'paid', paid_at = ? WHERE id = ? AND status = 'pending'").bind(at, orderId).run();
  if (!claimed.meta.changes) return publicOrder({ ...order, status: "paid" });
  const recipe = await env.DB.prepare("SELECT promo, promo_until FROM recipes WHERE id = ?").bind(order.recipe_id).first();
  const same = recipe?.promo === order.plan && recipe.promo_until > at;
  const from = same ? Date.parse(recipe.promo_until) : Date.now();
  const until = new Date(from + order.days * DAY).toISOString();
  await env.DB.prepare("UPDATE recipes SET promo = ?, promo_until = ? WHERE id = ?").bind(order.plan, until, order.recipe_id).run();
  return publicOrder({ ...order, status: "paid" });
}

// has QPay received the whole amount of this order's invoice? then the place goes on
async function checkQPay(env, order) {
  if (order.status === "paid" || !order.invoice_id) return publicOrder(order);
  return (await paidAmount(env, order.invoice_id)) >= order.amount ? settle(env, order.id) : publicOrder(order);
}

export async function payOrder(request, env, orderId) {
  const pay = payMode(env);
  if (!pay) return fail(501, "not_configured", "Payments are not open yet");
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
  if (!order) return fail(404, "not_found", "No such order");
  if (order.user_id !== user.id) return fail(403, "forbidden", "Not your order");
  if (pay === "test") return json({ order: await settle(env, orderId) });
  // the payment window asks every few seconds while it is open
  const slow = await spend(env, [[`paycheck:user:${user.id}`, 300, 3600]]);
  if (slow) return slow;
  try {
    return json({ order: await checkQPay(env, order) });
  } catch (err) {
    console.error(err);
    return fail(502, "pay_failed", "Could not reach QPay. Try again");
  }
}

// QPay calls this after a payment (GET or POST, ?order=<id>). Anyone could call it, so it only makes us ask QPay.
export async function qpayCallback(request, env) {
  const orderId = new URL(request.url).searchParams.get("order") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(orderId) || !qpayReady(env)) return fail(404, "not_found", "No such order");
  const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first();
  if (!order) return fail(404, "not_found", "No such order");
  const slow = await spend(env, [[`qpay-callback:${orderId}`, 30, 3600]]);
  if (slow) return slow;
  try {
    return json({ order: await checkQPay(env, order) });
  } catch (err) {
    console.error(err);
    return fail(502, "pay_failed", "Could not reach QPay");
  }
}
