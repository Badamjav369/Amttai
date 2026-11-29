// Paid places: POST /api/recipes/:id/order (the owner asks for a place; db keys: spotlight = "VIP", vip = "Онцлох"), POST /api/orders/:id/pay (test mode only:
// pays at once, so the whole flow can be tried), POST /api/pay/webhook (the payment provider says "paid").
// The price and the days are the server's (PLANS); a paid order sets recipes.promo / promo_until.
import { PLANS, SPOTLIGHT_SLOTS } from "../frontend/js/core/promo.js";
import { json, fail } from "./http.js";
import { currentUser } from "./auth.js";
import { spend } from "./limits.js";

const DAY = 86400000;
const publicOrder = (o) => ({ id: o.id, plan: o.plan, days: o.days, amount: o.amount, status: o.status });
const readJSON = (request) => request.json().catch(() => null);

export async function createOrder(request, env, id) {
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  const recipe = await env.DB.prepare("SELECT user_id, promo, promo_until FROM recipes WHERE id = ?").bind(id).first();
  if (!recipe) return fail(404, "not_found", "No such recipe");
  if (recipe.user_id !== user.id) return fail(403, "forbidden", "Only the person who added this recipe can do this");
  const body = await readJSON(request);
  const plan = typeof body?.plan === "string" && Object.hasOwn(PLANS, body.plan) ? body.plan : null;
  if (!plan) return fail(400, "invalid", "Choose a place", { fields: { plan: "invalid" } });

  const now = new Date().toISOString();
  const running = recipe.promo && recipe.promo_until > now ? recipe.promo : null;
  if (running === "spotlight" && plan === "vip") return fail(409, "already_featured", "This recipe is already featured");
  if (plan === "spotlight" && running !== "spotlight") {
    const taken = await env.DB.prepare("SELECT COUNT(*) AS n FROM recipes WHERE promo = 'spotlight' AND promo_until > ?").bind(now).first("n");
    if (taken >= SPOTLIGHT_SLOTS) return fail(409, "full", "All featured places are taken");
  }

  const waiting = await env.DB.prepare("SELECT * FROM orders WHERE recipe_id = ? AND user_id = ? AND plan = ? AND status = 'pending'").bind(id, user.id, plan).first();
  if (waiting) return json({ order: publicOrder(waiting), testPay: env.PAY_MODE === "test" });
  const slow = await spend(env, [[`order:user:${user.id}`, 10, 3600]]);
  if (slow) return slow;

  const order = { id: crypto.randomUUID(), plan, days: PLANS[plan].days, amount: PLANS[plan].price, status: "pending" };
  await env.DB.prepare("INSERT INTO orders (id, recipe_id, user_id, plan, days, amount) VALUES (?, ?, ?, ?, ?, ?)").bind(order.id, id, user.id, plan, order.days, order.amount).run();
  return json({ order: publicOrder(order), testPay: env.PAY_MODE === "test" }, 201);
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

export async function payOrder(request, env, orderId) {
  if (env.PAY_MODE !== "test") return fail(501, "not_configured", "Payments are not open yet");
  const user = await currentUser(request, env);
  if (!user) return fail(401, "unauthorized", "Sign in first");
  const owner = await env.DB.prepare("SELECT user_id FROM orders WHERE id = ?").bind(orderId).first("user_id");
  if (!owner) return fail(404, "not_found", "No such order");
  if (owner !== user.id) return fail(403, "forbidden", "Not your order");
  return json({ order: await settle(env, orderId) });
}

const same = (a, b) => a.length === b.length && [...a].reduce((x, c, i) => x | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

// the payment provider calls this with the shared secret and { orderId }
export async function webhook(request, env) {
  const secret = env.PAY_WEBHOOK_SECRET;
  const given = request.headers.get("x-webhook-secret") ?? "";
  if (!secret || !same(given, secret)) return fail(401, "unauthorized", "Bad secret");
  const body = await readJSON(request);
  if (typeof body?.orderId !== "string") return fail(400, "invalid", "orderId is required");
  const order = await settle(env, body.orderId);
  return order ? json({ order }) : fail(404, "not_found", "No such order");
}
