// One recipe, in two shapes: the card (big picture) and the row (small picture, for side lists).
// The save button works the same everywhere: every [data-save="id"] button on the page stays in step,
// and the number on the top bar's heart counts the saved ones.
import { t, tr } from "../core/i18n.js";
import { icon } from "./icons.js";

// The picture of a recipe: the photo the person uploaded (any size, any colors: it is cropped to fill the frame), or a plain toned frame with a fork and spoon when there is none.
export const picture = (r) =>
  r.photo ? `<img class="photo" src="${r.photo}" alt="" loading="lazy" decoding="async">` : `<span class="photo photo--empty">${icon("utensils")}</span>`;

const saveButton = (r, className = "") =>
  `<button class="icon-btn ${className}" type="button" data-save="${r.id}" aria-pressed="false" aria-label="${t("action.save")}: ${tr(r.title)}">${icon("heart")}</button>`;

// Every card is the same size: a toned stage (minutes, rating, the dish, buttons that show on hover) inside a double frame and a white label (category, name, kcal, price).
// Price is 1–3 dollar signs; the lit ones are how expensive it is (cheap = 1).
const price = (cost) => {
  const n = cost === "cheap" ? 1 : 2;
  return `<b>${"$".repeat(n)}</b><i>${"$".repeat(3 - n)}</i>`;
};

export const recipeCard = (r, { eyebrow = t(`filter.${r.cats[0]}`), mod = "" } = {}) => `
<article class="recipe-card lift${mod}${r.photo ? " has-photo" : ""}" data-tone="${r.tone}" data-tags="${r.tags}" data-title="${(r.title.mn + " " + r.title.en).toLowerCase()}" data-minutes="${r.minutes}" data-rating="${r.rating}">
  <div class="recipe-card__stage">
    <span class="recipe-card__time">${icon("clock")}${r.minutes} ${t("unit.min")}</span>
    <span class="recipe-card__rating">${icon("star", true)}${r.rating.toFixed(1)}</span>
    ${picture(r)}
    <div class="recipe-card__actions">
      <a class="btn btn--accent btn--lg btn--sm" href="/recipe/${r.id}">${t("action.view")}${icon("utensils")}</a>
      ${saveButton(r)}
    </div>
  </div>
  <div class="recipe-card__sheet">
    <p class="recipe-card__eyebrow">${eyebrow}</p>
    <h3 class="recipe-card__title"><a href="/recipe/${r.id}">${tr(r.title)}</a></h3>
    <p class="recipe-card__meta">
      <span class="recipe-card__kcal">${icon("flame")}${r.kcal} ${t("unit.kcal")}</span>
      <span class="recipe-card__price" role="img" aria-label="${t("cost.label")}: ${t(`cost.${r.cost}`)}">${price(r.cost)}</span>
    </p>
  </div>
  <button class="recipe-card__toggle" type="button" aria-label="${tr(r.title)}"></button>
</article>`;

// Compact photo tile: photo fills the square, title and rating sit on a soft shade at the bottom.
export const recipeTile = (r) => `
<article class="recipe-tile lift" data-tone="${r.tone}">
  ${picture(r)}
  <span class="recipe-tile__time">${icon("clock")}${r.minutes} ${t("unit.min")}</span>
  ${saveButton(r)}
  <div class="recipe-tile__info">
    <h3 class="recipe-tile__title"><a href="/recipe/${r.id}">${tr(r.title)}</a></h3>
    <span class="recipe-tile__rating">${icon("star", true)}${r.rating.toFixed(1)}</span>
  </div>
</article>`;

export const recipeGrid = (list) => `<div class="recipe-grid" data-recipes>${list.map((r) => recipeCard(r)).join("")}</div>`;
export const recipeTiles = (list) => `<div class="recipe-tiles">${list.map(recipeTile).join("")}</div>`;
export { saveButton };

export function initSaveButtons() {
  const saved = new Set();
  const counters = document.querySelectorAll("[data-saved-count]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // One toast for the whole page: slides up when something is saved or removed.
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  document.body.append(toast);
  let hideTimer;
  const notify = (on) => {
    toast.classList.toggle("toast--off", !on);
    toast.innerHTML = `<span class="toast__badge">${icon("heart")}</span><span class="toast__text">${t(on ? "save.added" : "save.removed")}</span>`;
    toast.classList.remove("is-on");
    void toast.offsetWidth;
    toast.classList.add("is-on");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => toast.classList.remove("is-on"), 2400);
  };

  // A small burst of dots around the heart.
  const burst = (button) => {
    if (reduce) return;
    for (let i = 0; i < 8; i++) {
      const dot = document.createElement("i");
      dot.className = "burst";
      dot.style.setProperty("--a", `${i * 45}deg`);
      button.append(dot);
      dot.addEventListener("animationend", () => dot.remove());
    }
  };

  document.addEventListener("click", (e) => {
    const button = e.target.closest("[data-save]");
    if (!button) return;
    const id = button.dataset.save;
    const on = !saved.has(id);
    on ? saved.add(id) : saved.delete(id);
    for (const b of document.querySelectorAll(`[data-save="${id}"]`)) b.setAttribute("aria-pressed", String(on));
    button.classList.remove("is-pop");
    void button.offsetWidth;
    button.classList.add("is-pop");
    if (on) burst(button);
    notify(on);
    for (const c of counters) {
      c.textContent = saved.size;
      c.hidden = saved.size === 0;
      c.classList.remove("is-bump");
      void c.offsetWidth;
      c.classList.add("is-bump");
    }
  });
}

// Phones have no hover: tap a card to show its buttons (one card at a time); tap elsewhere or press Esc to hide them.
export function initRecipeCards() {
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

