// Page: the recipes this browser saved (/saved), newest saved first.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipes } from "../core/api.js";
import { saved } from "../core/me.js";
import { icon } from "../components/icons.js";
import { recipeCard } from "../components/recipe-card.js";
import { countText } from "./recipes.js";

export async function view() {
  const all = await getRecipes();
  const byId = new Map(all.map((r) => [r.id, r]));
  saved.keepOnly(new Set(byId.keys())); // a deleted recipe leaves the list
  const list = saved.ids().map((id) => byId.get(id));

  return {
    title: `${t("saved.title")} — ${SITE.name}`,
    description: t("saved.title"),
    data: { list },
    html: html`
<div class="saved">
  <div class="page-head">
    <h1 class="page-head__title">${t("saved.title")}</h1>
    <p class="page-head__meta" data-count aria-live="polite">${countText(list.length)}</p>
  </div>
  <h2 class="sr-only">${t("recipes.results")}</h2>
  <div class="recipe-grid" data-recipes>${list.map((r) => recipeCard(r))}</div>
  <div class="empty empty--inline" data-empty${list.length ? html` hidden` : ""}>
    <div class="tile orb orb--icon" data-tone="berry" aria-hidden="true">${icon("heart")}</div>
    <p class="empty__title">${t("saved.empty")}</p>
    <a class="btn btn--accent btn--lg" href="/recipes">${t("action.browse")}${icon("arrow")}</a>
  </div>
</div>`,
  };
}
