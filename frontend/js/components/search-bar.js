// The search field. On its own (the home page) it opens the Recipes page with the results; the Recipes page
// filters as you type.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { icon } from "./icons.js";

export const searchBar = (value = "") => html`
<form class="search" role="search" action="/recipes">
  <span class="search__icon">${icon("search")}</span>
  <input class="search__input" type="search" name="q" value="${value}" placeholder="${t("search.placeholder")}" aria-label="${t("search.label")}" autocomplete="off" enterkeyhint="search">
  <button class="search__submit btn btn--accent" type="submit">${t("search.submit")}</button>
</form>`;
