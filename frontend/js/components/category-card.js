// The category chips (time, budget, meals, kinds of food): a round picture and a name, in one row that scrolls
// sideways (arrow buttons on wide screens). Tap one to filter (one on at a time).
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { art } from "./art.js";
import { icon } from "./icons.js";

export const categoryChip = (c, on) => html`
<button class="cat-chip" type="button" data-cat="${c.id}" aria-pressed="${on}">
  <span class="tile orb" data-tone="${c.tone}">${art(c.art)}</span><span class="cat-chip__name">${t(`filter.${c.id}`)}</span>
</button>`;

export const categoryRow = (list, current = "all") => html`
<div class="scroller" data-scroller>
  <button class="icon-btn scroller__btn scroller__btn--prev" type="button" data-scroll="-1" aria-label="${t("scroll.prev")}" tabindex="-1" disabled>${icon("chevronLeft")}</button>
  <div class="cat-row" role="group" aria-label="${t("filter.label")}">${list.map((c) => categoryChip(c, c.id === current))}</div>
  <button class="icon-btn scroller__btn scroller__btn--next" type="button" data-scroll="1" aria-label="${t("scroll.next")}" tabindex="-1">${icon("chevronRight")}</button>
</div>`;

// The arrows scroll by most of a screen and switch off at either end. Which end is in view is watched with an
// IntersectionObserver on the first and last chip, never by reading positions on every scroll.
export function initScrollers(root = document) {
  for (const box of root.querySelectorAll("[data-scroller]")) {
    const row = box.querySelector(".cat-row");
    const [prev, next] = box.querySelectorAll("[data-scroll]");
    box.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-scroll]");
      if (btn) row.scrollBy({ left: Number(btn.dataset.scroll) * row.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
    const edges = new IntersectionObserver(
      (entries) => {
        for (const e of entries) (e.target === row.firstElementChild ? prev : next).disabled = e.isIntersecting;
        box.classList.toggle("is-start", prev.disabled);
        box.classList.toggle("is-end", next.disabled);
      },
      { root: row, threshold: 0.95 },
    );
    edges.observe(row.firstElementChild);
    edges.observe(row.lastElementChild);
    // the chosen chip is brought into view when the page opens
    const on = row.querySelector('[aria-pressed="true"]');
    if (on && on !== row.firstElementChild) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.clientWidth / 2;
  }
}
