// The search field, a page block (the home page puts it at the top of the categories). Submitting opens the Recipes page with the results.
import { t } from "../core/i18n.js";
import { icon } from "./icons.js";

export const searchBar = () => `
<form class="search" role="search" action="/recipes">
  <input class="search__input" type="search" name="q" placeholder="${t("search.placeholder")}" aria-label="${t("search.label")}" autocomplete="off">
  <button class="search__submit" type="submit" aria-label="${t("search.submit")}">${icon("search")}</button>
</form>`;

