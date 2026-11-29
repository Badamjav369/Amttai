// Page: the people you follow (/following), newest first. Signed out, features/following/following.js sends the
// visitor home.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getFollowing } from "../core/api.js";
import { account } from "../core/me.js";
import { icon } from "../components/icons.js";
import { personCard } from "../components/person-card.js";

export async function view() {
  if (!account.user) return { title: SITE.name, html: html`` };
  const people = await getFollowing();
  return {
    title: `${t("following.title")} — ${SITE.name}`,
    description: t("following.title"),
    html: html`
<div class="following">
  <div class="page-head"><h1 class="page-head__title">${t("following.title")}</h1></div>
  ${people.length
    ? html`<div class="people-grid">${people.map(personCard)}</div>`
    : html`<div class="empty empty--inline">
        <div class="tile orb orb--icon" data-tone="lavender" aria-hidden="true">${icon("users")}</div>
        <p class="empty__title">${t("following.empty")}</p>
        <a class="btn btn--accent btn--lg" href="/recipes">${t("action.browse")}${icon("arrow")}</a>
      </div>`}
</div>`,
  };
}
