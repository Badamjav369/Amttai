// Paid places: asking for VIP / Онцлох (db: spotlight / vip), paying (test mode, QPay), and the time that follows.
import test from "node:test";
import assert from "node:assert/strict";
import { newEnv, browser } from "./helpers.js";
import { PLANS, SPOTLIGHT_SLOTS, FEATURED_SLOTS } from "../frontend/js/core/promo.js";

const recipe = { title: "Хонины шөл", minutes: 40, servings: 4, kcal: 380, cats: ["soup"], ingredients: [{ amount: 1, unit: "kg", name: "Хонины мах" }], steps: ["Махаа буцалгана."] };
// a recipe good enough for a paid place: a photo, 3 ratings, 4.5 on average (set straight in the database)
const good = (env, id) => env.DB.prepare("UPDATE recipes SET photo = '/api/media/x', rating = 4.5, rating_count = 3 WHERE id = ?").bind(id).run();
let envNow;
const add = async (b, title = recipe.title, { ready = true } = {}) => {
  const f = new FormData();
  f.set("data", JSON.stringify({ ...recipe, title }));
  const id = (await (await b.call("/api/recipes", { method: "POST", body: f })).json()).recipe.id;
  if (ready) await good(envNow, id);
  return id;
};
const order = (b, id, plan) => b.post(`/api/recipes/${id}/order`, { plan });
const promoRow = (env, id) => env.DB.prepare("SELECT promo, promo_until FROM recipes WHERE id = ?").bind(id).first();

async function setup(extra = { PAY_MODE: "test" }) {
  const env = newEnv(extra);
  envNow = env;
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

test("a featured recipe cannot buy a lower place; VIP and Онцлох places are limited, in all and per person", async () => {
  const { env, bat, id } = await setup();
  const pay = async (b, rid, plan) => b.post(`/api/orders/${(await (await order(b, rid, plan)).json()).order.id}/pay`);
  const someone = async (n) => {
    const b = browser(env);
    await b.signUp(`Хүн ${n}`, `person${n}@example.com`);
    return b;
  };
  await pay(bat, id, "spotlight");
  assert.equal((await order(bat, id, "vip")).status, 409);
  const second = await add(bat, "Хоёр дахь жор");
  const limit = await order(bat, second, "spotlight");
  assert.equal(limit.status, 409);
  assert.equal((await limit.json()).error.code, "limit", "one VIP per person at a time");
  for (let i = 1; i < SPOTLIGHT_SLOTS; i++) {
    const b = await someone(i);
    await pay(b, await add(b, `Жор ${i}`), "spotlight");
  }
  const other = await someone(9);
  const extra = await add(other, "Дахин нэг жор");
  const full = await order(other, extra, "spotlight");
  assert.equal(full.status, 409);
  assert.equal((await full.json()).error.code, "full");
  assert.equal((await order(bat, id, "spotlight")).status, 201, "a running VIP can add time even when all places are taken");
  await env.DB.prepare("UPDATE recipes SET promo_until = '2020-01-01T00:00:00.000Z' WHERE promo = 'spotlight'").run();
  assert.equal((await order(other, extra, "spotlight")).status, 201, "an ended place is free again");
});

test("Онцлох: two per person, a few in all", async () => {
  const { env, bat } = await setup();
  const pay = async (b, rid, plan) => b.post(`/api/orders/${(await (await order(b, rid, plan)).json()).order.id}/pay`);
  await pay(bat, await add(bat, "Анхны жор"), "vip");
  await pay(bat, await add(bat, "Бусад жор"), "vip");
  const third = await order(bat, await add(bat, "Вандуйтай жор"), "vip");
  assert.equal((await third.json()).error.code, "limit");
  for (let i = 2; i < FEATURED_SLOTS; i += 2) {
    const b = browser(env);
    await b.signUp(`Хүн ${i}`, `p${i}@example.com`);
    await pay(b, await add(b, `Гурил ${i}`), "vip");
    await pay(b, await add(b, `Давс ${i}`), "vip");
  }
  const late = browser(env);
  await late.signUp("Хоцорсон", "late@example.com");
  const res = await order(late, await add(late, "Ердийн жор"), "vip");
  assert.equal((await res.json()).error.code, "full");
});

test("only a good recipe can have a paid place: a photo, 3 or more ratings, 4.0 or more", async () => {
  const { env, bat } = await setup();
  const id = await add(bat, "Шинэ жор", { ready: false });
  const why = async () => (await (await order(bat, id, "vip")).json()).error;
  assert.deepEqual(await why().then((e) => [e.code, e.reason]), ["not_ready", "photo"]);
  await env.DB.prepare("UPDATE recipes SET photo = '/api/media/x', rating = 5, rating_count = 2 WHERE id = ?").bind(id).run();
  assert.equal((await why()).reason, "ratings");
  await env.DB.prepare("UPDATE recipes SET rating = 3.6, rating_count = 5 WHERE id = ?").bind(id).run();
  assert.equal((await why()).reason, "rating");
  await env.DB.prepare("UPDATE recipes SET rating = 4.2 WHERE id = ?").bind(id).run();
  assert.equal((await order(bat, id, "vip")).status, 201);
});

test("without a way to pay, nobody can ask for a place or pay by hand", async () => {
  const { bat, id } = await setup({});
  const res = await order(bat, id, "vip");
  assert.equal(res.status, 501);
  assert.equal((await res.json()).error.code, "not_configured");
  assert.equal((await bat.post("/api/orders/00000000-0000-4000-8000-000000000000/pay")).status, 501);
});

// QPay's merchant API, played by a stand-in for fetch: the token, invoices, and the payments made so far
function fakeQPay() {
  const paid = new Map(); // invoice id → ₮ paid
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const { pathname } = new URL(url);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path: pathname, body, auth: init.headers?.authorization });
    const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    if (pathname === "/v2/auth/token") return init.headers.authorization === `Basic ${btoa("amttai:pw")}` ? reply({ access_token: "tok", expires_in: 600 }) : reply({}, 401);
    if (init.headers?.authorization !== "Bearer tok") return reply({}, 401);
    if (pathname === "/v2/invoice") {
      const id = `inv-${body.sender_invoice_no}`;
      paid.set(id, 0);
      return reply({ invoice_id: id, qr_image: "iVBORw0KGgo=", qPay_shortUrl: "https://qpay.mn/s/x", urls: [{ name: "Khan Bank", logo: "https://qpay.mn/k.png", link: "khanbank://q?x=1" }, { name: "Bad", link: "javascript:alert(1)" }] });
    }
    if (pathname === "/v2/payment/check") {
      const amount = paid.get(body.object_id) ?? 0;
      return reply({ count: amount ? 1 : 0, paid_amount: amount, rows: amount ? [{ payment_status: "PAID", payment_amount: String(amount) }] : [] });
    }
    return reply({}, 404);
  };
  return { paid, calls, restore: () => (globalThis.fetch = real) };
}

test("with QPay: the order gets an invoice, and the place goes on only when QPay has the whole amount", async (t) => {
  const qpay = fakeQPay();
  t.after(qpay.restore);
  const { env, bat, sarnai, id } = await setup({ QPAY_USERNAME: "amttai", QPAY_PASSWORD: "pw", QPAY_INVOICE_CODE: "AMTTAI_INVOICE", SITE_URL: "https://amttai.mn" });
  const res = await order(bat, id, "vip");
  assert.equal(res.status, 201);
  const { order: o, pay, invoice } = await res.json();
  assert.equal(pay, "qpay");
  assert.deepEqual(invoice, { qr: "iVBORw0KGgo=", link: "https://qpay.mn/s/x", apps: [{ name: "Khan Bank", logo: "https://qpay.mn/k.png", link: "khanbank://q?x=1" }] }, "a link that is not a link is dropped");
  const made = qpay.calls.find((c) => c.path === "/v2/invoice").body;
  assert.deepEqual([made.invoice_code, made.sender_invoice_no, made.amount, made.callback_url], ["AMTTAI_INVOICE", o.id, PLANS.vip.price, `https://amttai.mn/api/pay/qpay?order=${o.id}`]);
  assert.deepEqual((await (await order(bat, id, "vip")).json()).invoice, invoice, "the waiting order keeps its invoice");
  assert.equal(qpay.calls.filter((c) => c.path === "/v2/invoice").length, 1);

  const check = async (b) => b.post(`/api/orders/${o.id}/pay`);
  assert.equal((await check(sarnai)).status, 403);
  assert.equal((await (await check(bat)).json()).order.status, "pending");
  assert.equal((await bat.call(`/api/pay/qpay?order=${o.id}`)).status, 200, "a callback before the money changes nothing");
  assert.equal((await promoRow(env, id)).promo, null);

  qpay.paid.set(`inv-${o.id}`, PLANS.vip.price - 1);
  assert.equal((await (await check(bat)).json()).order.status, "pending", "less than the price is not paid");
  qpay.paid.set(`inv-${o.id}`, PLANS.vip.price);
  const after = await browser(env).call(`/api/pay/qpay?order=${o.id}`, { method: "POST" });
  assert.equal((await after.json()).order.status, "paid", "QPay's callback switches the place on after asking QPay");
  assert.equal((await promoRow(env, id)).promo, "vip");
  assert.equal((await (await check(bat)).json()).order.status, "paid");
  assert.equal((await browser(env).call("/api/pay/qpay?order=nope")).status, 404);
});

test("when QPay cannot be reached, the person is told and nothing is paid", async (t) => {
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response("down", { status: 503 });
  t.after(() => (globalThis.fetch = real));
  const { env, bat, id } = await setup({ QPAY_USERNAME: "other", QPAY_PASSWORD: "pw2", QPAY_INVOICE_CODE: "X" });
  const res = await order(bat, id, "spotlight");
  assert.equal(res.status, 502);
  assert.equal((await res.json()).error.code, "pay_failed");
  assert.equal((await promoRow(env, id)).promo, null);
});
