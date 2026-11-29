// Paid places: asking for VIP / Онцлох (db: spotlight / vip), paying (test mode and the provider's webhook), and the time that follows.
import test from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser } from "./helpers.js";
import { PLANS, SPOTLIGHT_SLOTS } from "../frontend/js/core/promo.js";

const recipe = { title: "Хонины шөл", minutes: 40, servings: 4, kcal: 380, cats: ["soup"], ingredients: [{ amount: 1, unit: "kg", name: "Хонины мах" }], steps: ["Махаа буцалгана."] };
const add = async (b, title = recipe.title) => {
  const f = new FormData();
  f.set("data", JSON.stringify({ ...recipe, title }));
  return (await (await b.call("/api/recipes", { method: "POST", body: f })).json()).recipe.id;
};
const order = (b, id, plan) => b.post(`/api/recipes/${id}/order`, { plan });
const promoRow = (env, id) => env.DB.prepare("SELECT promo, promo_until FROM recipes WHERE id = ?").bind(id).first();

async function setup(extra = { PAY_MODE: "test" }) {
  const env = newEnv(extra);
  const [bat, sarnai] = [browser(env), browser(env)];
  await bat.signUp("Бат", "bat@example.com");
  await sarnai.signUp("Сарнай", "sarnai@example.com");
  return { env, bat, sarnai, id: await add(bat) };
}

test("an order needs the owner and a known plan; the price is the server's", async () => {
  const { env, bat, sarnai, id } = await setup();
  assert.equal((await order(browser(env), id, "vip")).status, 401);
  assert.equal((await order(sarnai, id, "vip")).status, 403);
  assert.equal((await order(bat, "no-such-one", "vip")).status, 404);
  for (const plan of ["gold", "", null, 5, "__proto__"]) assert.equal((await order(bat, id, plan)).status, 400);
  const res = await order(bat, id, "vip");
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.deepEqual({ plan: body.order.plan, days: body.order.days, amount: body.order.amount, status: body.order.status }, { plan: "vip", days: PLANS.vip.days, amount: PLANS.vip.price, status: "pending" });
  assert.equal((await promoRow(env, id)).promo, null, "not paid yet: nothing changes");
  assert.equal((await (await order(bat, id, "vip")).json()).order.id, body.order.id, "the same open order comes back");
});

test("paying switches the place on for its days; paying again adds time", async () => {
  const { env, bat, sarnai, id } = await setup();
  const { order: o } = await (await order(bat, id, "vip")).json();
  assert.equal((await sarnai.post(`/api/orders/${o.id}/pay`)).status, 403);
  assert.equal((await bat.post(`/api/orders/${o.id}/pay`)).status, 200);
  let row = await promoRow(env, id);
  assert.equal(row.promo, "vip");
  const days = (Date.parse(row.promo_until) - Date.now()) / 86400000;
  assert.ok(days > PLANS.vip.days - 0.01 && days <= PLANS.vip.days);
  await bat.post(`/api/orders/${o.id}/pay`); // the same order again: no extra time
  assert.equal((await promoRow(env, id)).promo_until, row.promo_until);
  const again = (await (await order(bat, id, "vip")).json()).order;
  await bat.post(`/api/orders/${again.id}/pay`);
  const longer = (Date.parse((await promoRow(env, id)).promo_until) - Date.parse(row.promo_until)) / 86400000;
  assert.ok(Math.abs(longer - PLANS.vip.days) < 0.01, "a second paid order adds its days");
  const shown = (await (await bat.call(`/api/recipes/${id}`)).json()).recipe;
  assert.equal(shown.promo, "vip");
});

test("a featured recipe cannot buy a lower place, and the VIP (spotlight) places are limited", async () => {
  const { env, bat, id } = await setup();
  const pay = async (b, rid, plan) => b.post(`/api/orders/${(await (await order(b, rid, plan)).json()).order.id}/pay`);
  await pay(bat, id, "spotlight");
  assert.equal((await order(bat, id, "vip")).status, 409);
  for (let i = 1; i < SPOTLIGHT_SLOTS; i++) await pay(bat, await add(bat, `Жор ${i}`), "spotlight");
  const extra = await add(bat, "Дахин нэг жор");
  const full = await order(bat, extra, "spotlight");
  assert.equal(full.status, 409);
  assert.equal((await full.json()).error.code, "full");
  assert.equal((await order(bat, id, "spotlight")).status, 201, "a running VIP can add time even when all places are taken");
  assert.equal((await order(bat, extra, "vip")).status, 201, "vip is not limited");
  await env.DB.prepare("UPDATE recipes SET promo_until = '2020-01-01T00:00:00.000Z' WHERE promo = 'spotlight'").run();
  assert.equal((await order(bat, extra, "spotlight")).status, 201, "an ended place is free again");
});

test("without test mode nobody can pay by hand; the provider's webhook needs its secret", async () => {
  const { env, bat, id } = await setup({ PAY_WEBHOOK_SECRET: "s3cret" });
  const { order: o, testPay } = await (await order(bat, id, "vip")).json();
  assert.equal(testPay, false);
  assert.equal((await bat.post(`/api/orders/${o.id}/pay`)).status, 501);
  const hook = (secret, orderId) => bat.post("/api/pay/webhook", { orderId }, secret ? { "x-webhook-secret": secret } : {});
  assert.equal((await hook(null, o.id)).status, 401);
  assert.equal((await hook("wrong", o.id)).status, 401);
  assert.equal((await hook("s3cret", "nope")).status, 404);
  assert.equal((await hook("s3cret", o.id)).status, 200);
  assert.equal((await promoRow(env, id)).promo, "vip");
  const closed = await setup({});
  assert.equal((await closed.bat.post("/api/pay/webhook", { orderId: "x" }, { "x-webhook-secret": "" })).status, 401, "no secret configured: always refused");
});
