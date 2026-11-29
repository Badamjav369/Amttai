// Saved page behavior: a recipe un-saved here (or in another tab) leaves the grid; the count and the empty state
// follow. Saved again from another tab, it comes back on the next visit.
import { saved, onMeChange } from "../../core/me.js";
import { countText } from "../../views/recipes.js";

export function init({ signal }) {
  const grid = document.querySelector("[data-recipes]");
  const count = document.querySelector("[data-count]");
  const empty = document.querySelector("[data-empty]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  const stop = onMeChange(() => {
    for (const card of grid.querySelectorAll(".recipe-card:not(.is-leaving)")) {
      if (saved.has(card.dataset.id)) continue;
      const remove = () => {
        card.remove();
        const n = grid.querySelectorAll(".recipe-card").length;
        count.textContent = countText(n);
        empty.hidden = n > 0;
      };
      if (reduce.matches) remove();
      else {
        card.classList.add("is-leaving");
        setTimeout(remove, 320);
      }
    }
  });
  signal.addEventListener("abort", stop);
}
