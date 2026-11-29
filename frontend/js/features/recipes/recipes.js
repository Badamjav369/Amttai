// Recipes page behavior: typing, a category or an order updates the address and shows the matching cards, in
// order, PAGE (18) at a time: the next batch is drawn when the end of the list comes near. A card drawn once is reused.
import { filterRecipes, toQuery } from "../../core/filter.js";
import { initScrollers } from "../../components/category-card.js";
import { recipeCard } from "../../components/recipe-card.js";
import { countText, PAGE } from "../../views/recipes.js";

export function init({ data, signal }) {
  const { recipes } = data;
  const state = { ...data.state };
  const grid = document.querySelector("[data-recipes]");
  const input = document.querySelector(".search__input");
  const count = document.querySelector("[data-count]");
  const empty = document.querySelector("[data-empty]");
  const more = document.querySelector("[data-more]");
  const cards = new Map([...grid.querySelectorAll(".recipe-card")].map((el) => [el.dataset.id, el]));
  initScrollers();

  let shown = [];
  let limit = PAGE;
  const make = (r) => {
    const tpl = document.createElement("template");
    tpl.innerHTML = String(recipeCard(r));
    return tpl.content.firstElementChild;
  };
  // draws the first `limit` matches; a card drawn once is kept and reused
  const draw = () => {
    grid.replaceChildren(...shown.slice(0, limit).map((r) => cards.get(r.id) ?? cards.set(r.id, make(r)).get(r.id)));
    more.hidden = limit >= shown.length;
    if (!more.hidden) { watch.unobserve(more); watch.observe(more); } // look again: it may still be in view
  };
  const watch = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    limit += PAGE;
    draw();
  }, { rootMargin: "600px 0px" });
  signal.addEventListener("abort", () => watch.disconnect());

  const apply = () => {
    shown = filterRecipes(recipes, state);
    limit = PAGE;
    draw();
    empty.hidden = shown.length > 0;
    count.textContent = countText(shown.length);
    for (const c of document.querySelectorAll(".cat-chip")) c.setAttribute("aria-pressed", String(c.dataset.cat === state.cat));
    for (const s of document.querySelectorAll("[data-sort]")) s.setAttribute("aria-pressed", String(s.dataset.sort === state.sort));
    history.replaceState(history.state, "", location.pathname + toQuery(state));
  };

  shown = filterRecipes(recipes, state);
  draw();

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
