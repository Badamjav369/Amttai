// The category chips (time, budget, meals, kinds of food): a round picture and a name. Tap one to filter the recipes below (one on at a time).
import { t } from "../core/i18n.js";
import { art } from "./art.js";

export const categoryChip = (c, on) => `
<button class="cat-chip lift" type="button" data-cat="${c.id}" aria-pressed="${on}">
  <span class="tile orb" data-tone="${c.tone}">${art(c.art)}</span><span class="cat-chip__name">${t(`filter.${c.id}`)}</span>
</button>`;

export const categoryRow = (list) => `<div class="cat-grid" role="group" aria-label="${t("filter.label")}">${list.map((c, i) => categoryChip(c, i === 0)).join("")}</div>`;
