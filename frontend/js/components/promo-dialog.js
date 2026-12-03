// "VIP / Онцлох": pick a place and pay for it (a small window like the report one). Used right after a recipe is
// added (with the place chosen in the form) and from the recipe page for a recipe that is already there.
// Resolves true once the place is paid. With QPay the window turns into the invoice (QR, bank apps on a phone) and asks
// the server every few seconds until the money is in; in test mode the button pays at once (backend/orders.js).
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { orderPlace, payOrder } from "../core/api.js";
import { PLANS, money } from "../core/promo.js";
import { icon } from "./icons.js";
import { planOptions } from "./plan-options.js";
import { toast } from "./toast.js";

export function openPromoDialog(recipeId, plan = "vip") {
  return new Promise((resolve) => {
    const opener = document.activeElement;
    const dialog = document.createElement("dialog");
    dialog.className = "dialog dialog--auth";
    dialog.setAttribute("aria-labelledby", "promo-title");
    dialog.innerHTML = html`
      <div class="dialog__box auth">
        <button class="icon-btn auth__close" type="button" data-close aria-label="${t("action.cancel")}">${icon("close")}</button>
        <h2 class="auth__title" id="promo-title">${t("plan.title")}</h2>
        <form class="auth__form" novalidate>
          ${planOptions({ selected: plan })}
          <p class="field__error" data-error hidden role="alert"></p>
          <button class="btn btn--accent auth__submit" type="submit"><span data-label></span></button>
        </form>
        <div class="qpay" data-qpay hidden></div>
      </div>`;
    document.body.append(dialog);

    const form = dialog.querySelector("form");
    const submit = form.querySelector("[type=submit]");
    const label = form.querySelector("[data-label]");
    const error = form.querySelector("[data-error]");
    const chosen = () => form.elements.plan.value;
    const draw = () => (label.textContent = `${t("plan.pay")} · ${money(PLANS[chosen()].price)}`);
    form.addEventListener("change", draw);
    draw();

    let paid = false;
    let timer = 0;
    const done = () => {
      paid = true;
      dialog.close("ok");
      toast(t("plan.paid"), { icon: "check" });
    };
    const errorKey = (err) => ({ full: "plan.full", already_featured: "plan.have", not_configured: "plan.nopay", too_many: "auth.err.many", limit: "plan.limit", pay_failed: "plan.payfail", not_ready: `plan.ready.${err.reason}` })[err.code] ?? `problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`;

    // QPay: the invoice in place of the form; asks every 4 s (and on the button) until the order is paid
    const showInvoice = (order, invoice) => {
      const box = dialog.querySelector("[data-qpay]");
      box.innerHTML = html`
        <p class="qpay__sum">${money(order.amount)}</p>
        ${invoice.qr ? html`<img class="qpay__qr" src="data:image/png;base64,${invoice.qr}" width="220" height="220" alt="QPay QR">` : ""}
        <p class="qpay__hint">${t("plan.scan")}</p>
        ${invoice.apps.length ? html`<div class="qpay__apps">${invoice.apps.map((a) => html`<a class="qpay__app" href="${a.link}" rel="noopener">${a.logo ? html`<img src="${a.logo}" alt="" width="40" height="40" loading="lazy">` : ""}<span>${a.name}</span></a>`)}</div>` : ""}
        <p class="field__error" data-qpay-error hidden role="status"></p>
        <button class="btn btn--accent auth__submit" type="button" data-check>${t("plan.check")}</button>`;
      form.hidden = true;
      box.hidden = false;
      const note = box.querySelector("[data-qpay-error]");
      const button = box.querySelector("[data-check]");
      const check = async (byHand) => {
        clearTimeout(timer);
        if (byHand) button.setAttribute("aria-busy", "true");
        try {
          const answer = await payOrder(order.id);
          if (answer.order.status === "paid") return done();
          if (byHand) (note.textContent = t("plan.waiting")), (note.hidden = false);
        } catch (err) {
          if (byHand) (note.textContent = t(errorKey(err))), (note.hidden = false);
        } finally {
          button.removeAttribute("aria-busy");
        }
        if (dialog.open) timer = setTimeout(() => check(false), 4000);
      };
      button.addEventListener("click", () => check(true));
      timer = setTimeout(() => check(false), 4000);
      button.focus();
    };
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog || e.target.closest("[data-close]")) dialog.close("cancel");
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      error.hidden = true;
      submit.disabled = true;
      submit.setAttribute("aria-busy", "true");
      try {
        const { order, pay, invoice } = await orderPlace(recipeId, chosen());
        if (order.status === "paid") return done();
        if (pay === "qpay") return showInvoice(order, invoice);
        if (pay !== "test") throw Object.assign(new Error("not open"), { code: "not_configured" });
        await payOrder(order.id);
        done();
      } catch (err) {
        submit.disabled = false;
        submit.removeAttribute("aria-busy");
        error.textContent = t(errorKey(err));
        error.hidden = false;
      }
    });

    dialog.showModal();
    dialog.addEventListener("close", () => {
      clearTimeout(timer);
      dialog.remove();
      if (opener?.isConnected) opener.focus();
      resolve(paid);
    });
  });
}
