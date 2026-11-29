// Page: profile (/profile), for signed-in people only: your photo and name (the pencil opens them for editing), the
// password (its own small window), how many recipes you added and saved, the recipes you added, and sign out. Signed out, features/profile/profile.js sends
// the visitor home.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipes, getPerson } from "../core/api.js";
import { account, saved, mine } from "../core/me.js";
import { icon } from "../components/icons.js";
import { avatarContent } from "../components/avatar.js";
import { section } from "../components/section-head.js";
import { medals } from "../components/achievements.js";
import { achievementsOf } from "../core/achievements.js";
import { recipeGrid } from "../components/recipe-card.js";

const MAX = { name: 40 };

export async function view() {
  const user = account.user;
  if (!user) return { title: SITE.name, html: html`` };
  const all = await getRecipes();
  const mineList = all.filter((r) => mine.has(r.id));
  const followers = await getPerson(user.id).then((p) => p.person.followerCount, () => 0); // for the follower achievements

  return {
    title: `${t("nav.profile")} — ${SITE.name}`,
    description: t("nav.profile"),
    html: html`
<div class="profile">
  <div class="page-head"><h1 class="page-head__title">${t("nav.profile")}</h1></div>

  <section class="panel profile-card" data-tone="lavender" aria-labelledby="who-title">
    <h2 class="sr-only" id="who-title">${t("profile.you")}</h2>
    <span class="profile-card__avatar" data-avatar aria-hidden="true">${avatarContent(user)}</span>
    <div class="profile-card__name">
      <div data-view>
        <p class="profile-card__title" data-name>${user.name}</p><p class="field__hint">${user.email}</p>
        ${user.verified ? "" : html`<p class="field__hint" data-unverified>${t("profile.unverified")} · <button class="link-btn" type="button" data-resend>${t("profile.resend")}</button></p>`}
      </div>
      ${medals(achievementsOf({ recipes: mineList, followers }), { view: true })}
      <form class="profile-card__edit" data-edit-form novalidate hidden>
        <div class="field">
          <input class="input" name="name" value="${user.name}" maxlength="${MAX.name}" autocomplete="name" aria-label="${t("auth.name")}">
          <p class="field__error" data-error="name" hidden></p>
        </div>
        <p class="field__error" data-error="photo" role="alert" hidden></p>
        <div class="profile-card__actions">
          <button class="btn btn--soft btn--small" type="button" data-photo-pick>${icon("image")}${t("profile.photo")}</button>
          <button class="icon-btn" type="button" data-photo-remove aria-label="${t("form.photoRemove")}" title="${t("form.photoRemove")}"${user.photo ? "" : html` hidden`}>${icon("trash")}</button>
          <input type="file" hidden data-photo-input accept="image/jpeg,image/png,image/webp,image/avif">
          <button class="btn btn--primary btn--small" type="submit">${t("action.save")}</button>
          <button class="btn btn--soft btn--small" type="button" data-edit-cancel>${t("action.cancel")}</button>
        </div>
      </form>
      <div class="profile-card__actions" data-view>
        <button class="icon-btn" type="button" data-edit aria-label="${t("profile.edit")}" title="${t("profile.edit")}">${icon("edit")}</button>
        <button class="btn btn--soft btn--small" type="button" data-password-open>${icon("lock")}${t("profile.password")}</button>
        <button class="btn btn--danger-solid btn--small" type="button" data-logout>${t("auth.logout")}</button>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><span class="stat__label">${t("profile.added")}</span><span class="stat__value">${mine.ids().length}</span></div>
      <a class="stat" href="/saved"><span class="stat__label">${t("nav.saved")}</span><span class="stat__value" data-saved-total>${saved.size}</span></a>
    </div>
  </section>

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
