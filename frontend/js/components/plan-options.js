// The places to choose from: VIP and Онцлох (and, in the add-recipe form, an ordinary free place first).
// One radio group; css: .pick (the same chips as the categories) + .plan.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { PLANS, money } from "../core/promo.js";

const option = (value, name, desc, price, checked) => html`
<label class="pick plan">
  <input class="pick__input" type="radio" name="plan" value="${value}"${checked ? html` checked` : ""}>
  <span class="pick__face plan__face">
    <b class="plan__name" data-promo="${value}">${name}</b>
    <span class="plan__desc">${desc}</span>
    <span class="plan__price">${price}</span>
  </span>
</label>`;

export const planOptions = ({ selected = "", free = false } = {}) => html`
<div class="plans" role="radiogroup">
  ${free ? option("", t("plan.free"), t("plan.free.desc"), t("plan.free.price"), !selected) : ""}
  ${["vip", "spotlight"].map((p) => option(p, t(`promo.${p}`), t(`plan.${p}.desc`), `${t("plan.days").replace("{n}", PLANS[p].days)} · ${money(PLANS[p].price)}`, selected === p))}
</div>`;
