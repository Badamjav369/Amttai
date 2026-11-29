// Page: a person's public page (/people/<id>): their photo and name, how many recipes and followers they have, a
// Follow button (not on your own page), and the recipes they added. Behavior: features/person/person.js.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getPerson } from "../core/api.js";
import { account, following } from "../core/me.js";
import { icon } from "../components/icons.js";
import { avatarContent } from "../components/avatar.js";
import { section } from "../components/section-head.js";
import { medals } from "../components/achievements.js";
import { achievementsOf } from "../core/achievements.js";
import { recipeGrid } from "../components/recipe-card.js";

export async function view({ id }) {
  const { person, recipes } = await getPerson(id);
  const own = account.user?.id === person.id;
  const on = following.has(person.id);

  return {
    title: `${person.name} — ${SITE.name}`,
    description: person.name,
    data: { person },
    html: html`
<div class="person">
  <div class="page-head">
    <button class="icon-btn" type="button" data-back="/recipes" aria-label="${t("action.back")}" title="${t("action.back")}">${icon("chevronLeft")}</button>
    <h1 class="page-head__title">${t("nav.profile")}</h1>
  </div>

  <section class="panel profile-card" data-tone="lavender" aria-labelledby="who-title">
    <span class="profile-card__avatar" aria-hidden="true">${avatarContent(person)}</span>
    <div class="profile-card__name">
      <h2 class="profile-card__title" id="who-title">${person.name}</h2>
      ${medals(achievementsOf({ recipes, followers: person.followerCount }))}
      ${own
        ? html`<div class="profile-card__actions"><a class="btn btn--soft btn--small" href="/profile">${icon("edit")}${t("profile.edit")}</a></div>`
        : html`<div class="profile-card__actions"><button class="btn btn--small ${on ? "btn--soft" : "btn--accent"}" type="button" data-follow aria-pressed="${on}">${icon("users")}<span data-follow-label>${t(on ? "person.following" : "person.follow")}</span></button></div>`}
    </div>
    <div class="stats">
      <div class="stat"><span class="stat__label">${t("profile.added")}</span><span class="stat__value">${person.recipeCount}</span></div>
      <div class="stat"><span class="stat__label">${t("person.followers")}</span><span class="stat__value" data-followers>${person.followerCount}</span></div>
    </div>
  </section>

  ${recipes.length
    ? section({ id: "recipes", title: t("profile.added") }, recipeGrid(recipes))
    : html`<div class="empty empty--inline">
        <div class="tile orb orb--icon" data-tone="peach" aria-hidden="true">${icon("book")}</div>
        <p class="empty__title">${t("person.none")}</p>
      </div>`}
</div>`,
  };
}
