// Recipes page behavior: the address (?q=…&cat=…&sort=…) decides what shows; search, category and sort update it and the cards.
import { initSaveButtons, initRecipeCards } from "../../components/recipe-card.js";

const SORTS = {
  new: (a, b) => a.i - b.i,
  quick: (a, b) => a.minutes - b.minutes || a.i - b.i,
  rating: (a, b) => b.rating - a.rating || a.i - b.i,
};

export function init() {
  initSaveButtons();
  initRecipeCards();

  const grid = document.querySelector("[data-recipes]");
  const input = document.querySelector(".search__input");
  const chips = [...document.querySelectorAll(".cat-chip")];
  const sorts = [...document.querySelectorAll(".sort__btn")];
  const empty = document.querySelector("[data-empty]");
  const cards = [...grid.children].map((el, i) => ({ el, i, minutes: +el.dataset.minutes, rating: +el.dataset.rating }));

  const params = new URLSearchParams(location.search);
  const state = {
    q: params.get("q") || "",
    cat: chips.some((c) => c.dataset.cat === params.get("cat")) ? params.get("cat") : "all",
    sort: params.get("sort") in SORTS ? params.get("sort") : "new",
  };
  input.value = state.q;

  const apply = () => {
    const q = state.q.trim().toLowerCase();
    let shown = 0;
    for (const card of cards) {
      const { tags, title } = card.el.dataset;
      card.el.hidden = !((state.cat === "all" || tags.split(" ").includes(state.cat)) && title.includes(q));
      if (!card.el.hidden) shown++;
    }
    grid.append(...[...cards].sort(SORTS[state.sort]).map((c) => c.el));
    empty.hidden = shown > 0;
    for (const c of chips) c.setAttribute("aria-pressed", String(c.dataset.cat === state.cat));
    for (const s of sorts) s.setAttribute("aria-pressed", String(s.dataset.sort === state.sort));
    const next = new URLSearchParams();
    if (state.q.trim()) next.set("q", state.q.trim());
    if (state.cat !== "all") next.set("cat", state.cat);
    if (state.sort !== "new") next.set("sort", state.sort);
    history.replaceState(null, "", next.size ? `?${next}` : location.pathname);
  };

  document.querySelector(".cat-grid").addEventListener("click", (e) => {
    const chip = e.target.closest(".cat-chip");
    if (!chip) return;
    state.cat = chip.dataset.cat;
    apply();
  });
  document.querySelector(".sort").addEventListener("click", (e) => {
    const btn = e.target.closest(".sort__btn");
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
    apply();
  });
  apply();
}
