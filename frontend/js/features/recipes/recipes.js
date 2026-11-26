// Recipes page behavior: typing, a category or an order updates the address and shows the matching cards, in
// order. The cards are drawn once by the view; here they are only hidden, shown and moved (no redraw).
import { filterRecipes, toQuery } from "../../core/filter.js";
import { initScrollers } from "../../components/category-card.js";
import { countText } from "../../views/recipes.js";

export function init({ data }) {
  const { recipes } = data;
  const state = { ...data.state };
  const grid = document.querySelector("[data-recipes]");
  const input = document.querySelector(".search__input");
  const count = document.querySelector("[data-count]");
  const empty = document.querySelector("[data-empty]");
  const cards = new Map([...grid.querySelectorAll(".recipe-card")].map((el) => [el.dataset.id, el]));
  initScrollers();

  const apply = () => {
    const shown = filterRecipes(recipes, state);
    const on = new Set(shown.map((r) => r.id));
    for (const [id, el] of cards) el.hidden = !on.has(id);
    grid.append(...shown.map((r) => cards.get(r.id)));
    empty.hidden = shown.length > 0;
    count.textContent = countText(shown.length);
    for (const c of document.querySelectorAll(".cat-chip")) c.setAttribute("aria-pressed", String(c.dataset.cat === state.cat));
    for (const s of document.querySelectorAll("[data-sort]")) s.setAttribute("aria-pressed", String(s.dataset.sort === state.sort));
    history.replaceState(null, "", location.pathname + toQuery(state));
  };

  document.querySelector(".cat-row").addEventListener("click", (e) => {
    const chip = e.target.closest(".cat-chip");
    if (!chip) return;
    state.cat = chip.dataset.cat;
    apply();
  });
  document.querySelector(".segmented").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-sort]");
    if (!btn) return;
    state.sort = btn.dataset.sort;
    apply();
  });
  input.addEventListener("input", () => {
    state.q = input.value;
    apply();
  });
  document.querySelector(".search").addEventListener("submit", (e) => {
    e.preventDefault();
    input.blur(); // closes the phone keyboard so the results can be seen
  });
  document.querySelector("[data-reset]").addEventListener("click", () => {
    Object.assign(state, { q: "", cat: "all" });
    input.value = "";
    apply();
    document.querySelector('.cat-chip[data-cat="all"]').scrollIntoView({ block: "nearest", inline: "center" });
    input.focus();
  });
}
