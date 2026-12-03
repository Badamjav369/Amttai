// The category chips (time, budget, meals, kinds of food): a round picture and a name, all of them in view (they wrap
// onto as many lines as they need, no scrolling sideways). Tap one to filter (one on at a time).
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { art } from "./art.js";

export const categoryChip = (c, on) => html`
<button class="cat-chip" type="button" data-cat="${c.id}" aria-pressed="${on}">
  <span class="tile orb" data-tone="${c.tone}">${art(c.art)}</span><span class="cat-chip__name">${t(`filter.${c.id}`)}</span>
</button>`;

export const categoryRow = (list, current = "all") => html`
<div class="scroller">
  <div class="cat-row" role="group" aria-label="${t("filter.label")}">${list.map((c) => categoryChip(c, c.id === current))}</div>
</div>`;
