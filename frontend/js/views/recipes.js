// Page component: all recipes, with search, categories and sorting. Behavior lives in features/recipes/recipes.js.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { searchBar } from "../components/search-bar.js";
import { categoryRow } from "../components/category-card.js";
import { recipeGrid } from "../components/recipe-card.js";
import { CATEGORIES, ALL_RECIPES } from "../data/recipes.js";

export const meta = { title: `${t("recipes.title")} — ${SITE.name}`, description: t("recipes.desc") };

const SORTS = ["new", "quick", "rating"];

export const main = `
<div class="recipes">
  <div class="section-head"><h1 class="section-head__title">${t("recipes.title")}</h1></div>
  ${searchBar()}
  ${categoryRow(CATEGORIES)}
  <div class="sort" role="group" aria-label="${t("sort.label")}">
    ${SORTS.map((s) => `<button class="btn btn--soft sort__btn" type="button" data-sort="${s}" aria-pressed="false">${t(`sort.${s}`)}</button>`).join("")}
  </div>
  ${recipeGrid(ALL_RECIPES)}
  <p class="recipe-empty" data-empty hidden>${t("filter.empty")}</p>
</div>`;
