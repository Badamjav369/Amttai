// One recipe, in two shapes: the card (big picture) and the tile (square photo, for side lists).
// The save button works the same everywhere: every [data-save="id"] button on the page stays in step (in other
// tabs too), and the number on the heart in the menu counts the saved ones. Saves live in core/me.js.
import { t, tr } from "../core/i18n.js";
import { html } from "../core/html.js";
import { saved, onMeChange } from "../core/me.js";
import { icon } from "./icons.js";
import { toast } from "./toast.js";

// The picture of a recipe: its photo (any size, any colors: it is cropped to fill the frame), or a plain toned
// frame with a fork and spoon when there is none.
export const picture = (r, { lazy = true } = {}) =>
  r.photo
    ? html`<img class="photo" src="${r.photo}" alt="" ${lazy ? "loading=lazy" : "fetchpriority=high"} decoding="async">`
    : html`<span class="photo photo--empty">${icon("utensils")}</span>`;

export const saveButton = (r, className = "") =>
  html`<button class="icon-btn ${className}" type="button" data-save="${r.id}" aria-pressed="${saved.has(r.id)}" aria-label="${t("action.save")}: ${tr(r.title)}">${icon("heart")}</button>`;

// the rating, or a "new" mark for a recipe nobody has rated yet
export const rating = (r, className) =>
  r.rating != null
    ? html`<span class="${className}">${icon("star", true)}${r.rating.toFixed(1)}</span>`
    : html`<span class="${className} is-new">${icon("sparkle")}${t("rating.none")}</span>`;

// Price is 1–3 dollar signs; the lit ones are how expensive it is (cheap = 1).
export const price = (cost) => {
  const n = cost === "cheap" ? 1 : 2;
  return html`<b>${"$".repeat(n)}</b><i>${"$".repeat(3 - n)}</i>`;
};

// Every card is the same size: a toned stage (minutes, rating, the dish, buttons that show on hover) and a plain
// label (category, name, kcal, price).
export const recipeCard = (r, { eyebrow = t(`filter.${r.cats[0]}`), mod = "", lazy = true, hidden = false } = {}) => html`
<article class="recipe-card lift${mod}${r.photo ? " has-photo" : ""}" data-tone="${r.tone}" data-id="${r.id}"${hidden ? html` hidden` : ""}>
  <div class="recipe-card__stage">
    <span class="recipe-card__time">${icon("clock")}${r.minutes} ${t("unit.min")}</span>
    ${rating(r, "recipe-card__rating")}
    ${picture(r, { lazy })}
    <div class="recipe-card__actions">
      <a class="btn btn--accent btn--lg btn--sm" href="/recipe/${r.id}" tabindex="-1">${t("action.view")}${icon("utensils")}</a>
      ${saveButton(r)}
    </div>
  </div>
  <div class="recipe-card__sheet">
    <p class="recipe-card__eyebrow">${eyebrow}</p>
    <h3 class="recipe-card__title"><a href="/recipe/${r.id}">${tr(r.title)}</a></h3>
    <p class="recipe-card__meta">
      <span class="recipe-card__kcal">${icon("flame")}${r.kcal != null ? `${r.kcal} ${t("unit.kcal")}` : "—"}</span>
      <span class="recipe-card__price" role="img" aria-label="${t("cost.label")}: ${t(`cost.${r.cost}`)}">${price(r.cost)}</span>
    </p>
  </div>
  <button class="recipe-card__toggle" type="button" aria-label="${tr(r.title)}" tabindex="-1"></button>
</article>`;

// Compact photo tile: the photo fills the square, title and rating sit on a soft shade at the bottom.
export const recipeTile = (r) => html`
<article class="recipe-tile lift" data-tone="${r.tone}" data-id="${r.id}">
  ${picture(r)}
  <span class="recipe-tile__time">${icon("clock")}${r.minutes} ${t("unit.min")}</span>
  ${saveButton(r)}
  <div class="recipe-tile__info">
    <h3 class="recipe-tile__title"><a href="/recipe/${r.id}">${tr(r.title)}</a></h3>
    ${rating(r, "recipe-tile__rating")}
  </div>
</article>`;

export const recipeGrid = (list) => html`<div class="recipe-grid" data-recipes>${list.map((r) => recipeCard(r))}</div>`;
export const recipeTiles = (list) => html`<div class="recipe-tiles">${list.map(recipeTile)}</div>`;

// restart a CSS animation on an element
const replay = (el, className) => {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
};

// Every save button and counter on the page, set from core/me.js. Runs after any change (this tab or another).
export function syncSaves(root = document) {
  for (const b of root.querySelectorAll("[data-save]")) b.setAttribute("aria-pressed", String(saved.has(b.dataset.save)));
  for (const c of document.querySelectorAll("[data-saved-count]")) {
    c.textContent = saved.size;
    c.hidden = saved.size === 0;
  }
}

let savesStarted = false;
export function initSaves() {
  if (savesStarted) return;
  savesStarted = true;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // a small burst of dots around the heart
  const burst = (button) => {
    if (reduce.matches) return;
    for (let i = 0; i < 8; i++) {
      const dot = document.createElement("i");
      dot.className = "burst";
      dot.style.setProperty("--a", `${i * 45}deg`);
      button.append(dot);
      setTimeout(() => dot.remove(), 650);
    }
  };

  document.addEventListener("click", (e) => {
    const button = e.target.closest("[data-save]");
    if (!button) return;
    const on = saved.toggle(button.dataset.save); // → onMeChange → syncSaves
    replay(button, "is-pop");
    if (on) burst(button);
    for (const c of document.querySelectorAll("[data-saved-count]")) replay(c, "is-bump");
    toast(t(on ? "save.added" : "save.removed"), { muted: !on });
  });
  onMeChange(() => syncSaves());
  syncSaves();
}

// Phones have no hover: tap a card to show its buttons (one card at a time); tap elsewhere or press Esc to hide them.
let cardsStarted = false;
export function initRecipeCards() {
  if (cardsStarted) return;
  cardsStarted = true;
  const close = (except) => {
    for (const card of document.querySelectorAll(".recipe-card.is-open")) if (card !== except) card.classList.remove("is-open");
  };
  document.addEventListener("click", (e) => {
    const toggle = e.target.closest(".recipe-card__toggle");
    if (!toggle) return close();
    const card = toggle.closest(".recipe-card");
    close(card);
    card.classList.toggle("is-open");
  });
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
  // a photo that does not load is dropped; the toned frame stays
  document.addEventListener("error", (e) => e.target.matches?.("img.photo") && e.target.remove(), true);
}
