// Page: all recipes, with search, categories and order. The address (?q=…&cat=…&sort=…) decides what shows, so
// the first paint is already filtered; features/recipes/recipes.js keeps it up to date as you type and tap.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipes } from "../core/api.js";
import { readQuery, filterRecipes, SORTS } from "../core/filter.js";
import { icon } from "../components/icons.js";
import { art } from "../components/art.js";
import { searchBar } from "../components/search-bar.js";
import { categoryRow } from "../components/category-card.js";
import { recipeCard } from "../components/recipe-card.js";
import { CATEGORIES } from "../data/categories.js";

// how many cards come at a time; the next batch loads as you scroll down
export const PAGE = 18;

export const countText = (n) => t(n === 1 ? "recipes.count.one" : "recipes.count").replace("{n}", n);

export async function view() {
  const recipes = await getRecipes();
  const state = readQuery(location.search, CATEGORIES.map((c) => c.id));
  const shown = filterRecipes(recipes, state);

  return {
    title: `${t("recipes.title")} — ${SITE.name}`,
    description: t("recipes.desc"),
    data: { recipes, state },
    html: html`
<div class="recipes">
  <div class="page-head">
    <h1 class="page-head__title">${t("recipes.title")}</h1>
    <p class="chip page-head__meta" data-count aria-live="polite">${countText(shown.length)}</p>
  </div>
  <div class="recipes__tools">
    ${searchBar(state.q)}
    <div class="segmented" role="group" aria-label="${t("sort.label")}">
      ${Object.keys(SORTS).map((s) => html`<button class="segmented__btn" type="button" data-sort="${s}" aria-pressed="${s === state.sort}">${t(`sort.${s}`)}</button>`)}
    </div>
  </div>
  ${categoryRow(CATEGORIES, state.cat)}
  <h2 class="sr-only">${t("recipes.results")}</h2>
  <div class="recipe-grid" data-recipes>
    ${shown.slice(0, PAGE).map((r) => recipeCard(r))}
  </div>
  <div data-more${shown.length > PAGE ? "" : html` hidden`}></div>
  <div class="empty empty--inline" data-empty${shown.length ? html` hidden` : ""}>
    <div class="tile orb" data-tone="sky" aria-hidden="true">${art("soup")}</div>
    <p class="empty__title">${t("filter.empty")}</p>
    <button class="btn btn--soft" type="button" data-reset>${icon("refresh")}${t("filter.reset")}</button>
  </div>
</div>`,
  };
}
