// One person in a list (the people you follow): photo or first letter, name, how many recipes. Opens their page.
import { html } from "../core/html.js";
import { avatarContent } from "./avatar.js";
import { countText } from "../views/recipes.js";

export const personCard = (p) => html`
<a class="panel person-card lift" href="/people/${p.id}">
  <span class="avatar person-card__avatar" aria-hidden="true">${avatarContent(p)}</span>
  <span class="person-card__text"><b>${p.name}</b><span class="field__hint">${countText(p.recipeCount)}</span></span>
</a>`;
