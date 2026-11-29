// "VIP / Онцлох": pick a place and pay for it (a small window like the report one). Used right after a recipe is
// added (with the place chosen in the form) and from the recipe page for a recipe that is already there.
// Resolves true once the place is paid. In test mode the button pays at once; a real provider plugs in at backend/orders.js.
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
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog || e.target.closest("[data-close]")) dialog.close("cancel");
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      error.hidden = true;
      submit.disabled = true;
      submit.setAttribute("aria-busy", "true");
      try {
        const { order, testPay } = await orderPlace(recipeId, chosen());
        if (!testPay) throw Object.assign(new Error("not open"), { code: "not_configured" });
        await payOrder(order.id);
        paid = true;
        dialog.close("ok");
        toast(t("plan.paid"), { icon: "check" });
      } catch (err) {
        submit.disabled = false;
        submit.removeAttribute("aria-busy");
        const key = { full: "plan.full", already_featured: "plan.have", not_configured: "plan.nopay", too_many: "auth.err.many" }[err.code] ?? `problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`;
        error.textContent = t(key);
        error.hidden = false;
      }
    });

    dialog.showModal();
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (opener?.isConnected) opener.focus();
      resolve(paid);
    });
  });
}
