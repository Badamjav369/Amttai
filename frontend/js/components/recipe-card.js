// One recipe, in two shapes: the card (big picture) and the tile (square photo, for side lists).
// The save button works the same everywhere: every [data-save="id"] button on the page stays in step (in other
// tabs too), and the number on the heart in the menu counts the saved ones. Saves live in core/me.js; without an
// account the heart opens the sign-in window.
import { t, tr } from "../core/i18n.js";
import { html } from "../core/html.js";
import { account, saved, onMeChange } from "../core/me.js";
import { icon } from "./icons.js";
import { avatarContent } from "./avatar.js";
import { toast } from "./toast.js";
import { signIn } from "./sign-in.js";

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

// "1 орц", "5 орц": counted from the ingredients, never typed in
export const ingredientsText = (n) => t(n === 1 ? "ingredients.one" : "ingredients.many").replace("{n}", n);

// Every card is the same size: a toned stage (minutes, rating, the dish, a save heart that shows on hover) and a plain
// label (category, name, kcal, ingredients).
// a VIP card also names its owner (photo or first letter, and the name), after the category
const owner = (r) => {
  const who = html`<span class="avatar avatar--xs" aria-hidden="true">${avatarContent({ photo: r.authorPhoto, name: r.author })}</span><span>${r.author}</span>`;
  return r.authorId ? html`<a class="recipe-card__owner" href="/people/${r.authorId}">${who}</a>` : html`<span class="recipe-card__owner">${who}</span>`;
};

export const recipeCard = (r, { eyebrow = r.promo === "spotlight" && r.author ? html`<span>${t(`filter.${r.cats[0]}`)}</span>${owner(r)}` : t(`filter.${r.cats[0]}`), mod = "", lazy = true, hidden = false, edit = false } = {}) => html`
<article class="recipe-card lift${mod}${r.promo ? ` recipe-card--paid recipe-card--${r.promo}` : ""}${r.photo ? " has-photo" : ""}" data-tone="${r.tone}" data-id="${r.id}"${hidden ? html` hidden` : ""}>
  <div class="recipe-card__stage">
    <span class="recipe-card__time">${icon("clock")}${r.minutes} ${t("unit.min")}</span>
    ${rating(r, "recipe-card__rating")}
    ${picture(r, { lazy })}
    ${r.promo ? html`<span class="recipe-card__promo" data-promo="${r.promo}">${t(`promo.${r.promo}`)}</span>` : ""}
    <div class="recipe-card__actions">
      ${edit ? html`<a class="icon-btn" href="/recipe/${r.id}/edit" aria-label="${t("action.edit")}: ${tr(r.title)}" title="${t("action.edit")}">${icon("edit")}</a>` : ""}
      <a class="icon-btn icon-btn--accent" href="/recipe/${r.id}" tabindex="-1" aria-label="${t("action.view")}: ${tr(r.title)}">${icon("arrow")}</a>
      ${saveButton(r)}
    </div>
  </div>
  <div class="recipe-card__sheet">
    <p class="recipe-card__eyebrow">${eyebrow}</p>
    <h3 class="recipe-card__title"><a href="/recipe/${r.id}">${tr(r.title)}</a></h3>
    <p class="recipe-card__meta">
      <span class="recipe-card__kcal">${icon("flame")}${r.kcal != null ? `${r.kcal} ${t("unit.kcal")}` : "—"}</span>
      <span class="recipe-card__count">${icon("leaf")}${ingredientsText(r.ingredientCount)}</span>
    </p>
  </div>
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

// edit: a pencil on each card (the list of your own recipes)
export const recipeGrid = (list, { edit = false } = {}) => html`<div class="recipe-grid" data-recipes>${list.map((r) => recipeCard(r, { edit }))}</div>`;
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
    if (!account.user) return signIn(); // saving needs an account
    const on = saved.toggle(button.dataset.save, () => toast(t("save.failed"), { icon: "alert", muted: true })); // → onMeChange → syncSaves
    replay(button, "is-pop");
    if (on) burst(button);
    for (const c of document.querySelectorAll("[data-saved-count]")) replay(c, "is-bump");
    toast(t(on ? "save.added" : "save.removed"), { muted: !on });
  });
  onMeChange(() => syncSaves());
  syncSaves();
}

// A photo that does not load is dropped; the toned frame stays.
let cardsStarted = false;
export function initRecipeCards() {
  if (cardsStarted) return;
  cardsStarted = true;
  // a photo that does not load is dropped; the toned frame stays
  document.addEventListener("error", (e) => e.target.matches?.("img.photo") && e.target.remove(), true);
}
