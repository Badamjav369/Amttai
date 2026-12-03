// Page: profile (/profile), for signed-in people only: the top (components/profile-hero.js) with your photo and name
// (Edit opens components/profile-dialog.js), the password (its own small window), how many recipes you added and saved, sign
// out; then your achievements and the recipes you added. Signed out, features/profile/profile.js sends the visitor home.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipes, getPerson } from "../core/api.js";
import { account, saved, mine } from "../core/me.js";
import { icon } from "../components/icons.js";
import { section } from "../components/section-head.js";
import { achievementsSection } from "../components/achievements.js";
import { achievementsOf } from "../core/achievements.js";
import { profileHero, profileTop, tally } from "../components/profile-hero.js";
import { recipeGrid } from "../components/recipe-card.js";

export async function view() {
  const user = account.user;
  if (!user) return { title: SITE.name, html: html`` };
  const all = await getRecipes();
  const mineList = all.filter((r) => mine.has(r.id));
  const followers = await getPerson(user.id).then((p) => p.person.followerCount, () => 0); // for the follower achievements
  const achievements = achievementsOf({ recipes: mineList, followers });

  return {
    title: `${t("nav.profile")} — ${SITE.name}`,
    description: t("nav.profile"),
    html: html`
<div class="profile">
  <div class="page-head"><h1 class="page-head__title">${t("nav.profile")}</h1></div>

  ${profileTop(profileHero({
    person: user,
    recipes: mineList,
    achievements,
    name: html`<h2 class="sr-only" id="who-title">${t("profile.you")}</h2>
      <p class="player__name" data-name>${user.name}</p><p class="field__hint">${user.email}</p>
      ${user.verified ? "" : html`<p class="field__hint" data-unverified>${t("profile.unverified")} · <button class="link-btn" type="button" data-resend>${t("profile.resend")}</button></p>`}`,
    actions: html`<div class="player__actions">
        <button class="btn btn--soft btn--small" type="button" data-edit>${icon("edit")}${t("profile.edit")}</button>
        <button class="btn btn--soft btn--small" type="button" data-password-open>${icon("lock")}${t("profile.password")}</button>
        <button class="btn btn--danger-solid btn--small" type="button" data-logout>${t("auth.logout")}</button>
      </div>`,
    tallies: [
      tally({ icon: "book", tone: "peach", n: mine.ids().length, label: t("profile.added") }),
      tally({ icon: "heart", tone: "berry", n: saved.size, label: t("nav.saved"), href: "/saved", attr: "data-saved-total" }),
    ],
  }), achievementsSection(achievements, { all: true }))}

  ${section(
    { id: "mine", title: t("profile.mine"), href: mineList.length ? "/recipe/new" : "", link: t("action.add") },
    mineList.length
      ? recipeGrid(mineList, { edit: true })
      : html`<div class="empty empty--inline">
          <div class="tile orb orb--icon" data-tone="peach" aria-hidden="true">${icon("book")}</div>
          <p class="empty__title">${t("profile.none")}</p>
          <a class="btn btn--accent btn--lg" data-spin href="/recipe/new">${t("action.add")}${icon("plus")}</a>
        </div>`,
  )}

  <div class="profile__danger"><button class="link-btn link-btn--danger" type="button" data-delete-account>${t("account.delete")}</button></div>
</div>`,
  };
}
