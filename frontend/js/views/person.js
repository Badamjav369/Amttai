// Page: a person's public page (/people/<id>): the top (components/profile-hero.js: photo, name, title, level, how
// many recipes and followers, a Follow button, not on your own page), their achievements, the recipes they added.
// Behavior: features/person/person.js.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getPerson } from "../core/api.js";
import { account } from "../core/me.js";
import { icon } from "../components/icons.js";
import { section } from "../components/section-head.js";
import { achievementsSection } from "../components/achievements.js";
import { achievementsOf } from "../core/achievements.js";
import { profileHero, profileTop, tally } from "../components/profile-hero.js";
import { followButton } from "../components/follow-button.js";
import { recipeGrid } from "../components/recipe-card.js";

export async function view({ id }) {
  const { person, recipes } = await getPerson(id);
  const own = account.user?.id === person.id;
  const achievements = achievementsOf({ recipes, followers: person.followerCount });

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

  ${profileTop(profileHero({
    person,
    recipes,
    achievements,
    name: html`<h2 class="player__name" id="who-title">${person.name}</h2>`,
    actions: own
      ? html`<div class="player__actions"><a class="btn btn--soft btn--small" href="/profile">${icon("edit")}${t("profile.edit")}</a></div>`
      : html`<div class="player__actions">${followButton(person.id)}</div>`,
    tallies: [
      tally({ icon: "book", tone: "peach", n: person.recipeCount, label: t("profile.added") }),
      tally({ icon: "users", tone: "sky", n: person.followerCount, label: t("person.followers"), attr: "data-followers" }),
    ],
  }), achievementsSection(achievements))}

  ${recipes.length
    ? section({ id: "recipes", title: t("profile.added") }, recipeGrid(recipes))
    : html`<div class="empty empty--inline">
        <div class="tile orb orb--icon" data-tone="peach" aria-hidden="true">${icon("book")}</div>
        <p class="empty__title">${t("person.none")}</p>
      </div>`}
</div>`,
  };
}
