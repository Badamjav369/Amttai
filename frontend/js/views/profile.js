// Page: profile (/profile). There are no accounts yet: this is what this browser knows — the name you sign your
// recipes with, the recipes you added, how many you saved — and the two settings (language, light/dark).
import { SITE } from "../core/site.js";
import { t, lang } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipes } from "../core/api.js";
import { saved, mine, myName } from "../core/me.js";
import { icon } from "../components/icons.js";
import { section } from "../components/section-head.js";
import { recipeGrid } from "../components/recipe-card.js";

export async function view() {
  const all = await getRecipes();
  const tokens = mine.all();
  const mineList = all.filter((r) => tokens[r.id]);
  const name = myName.get();
  const theme = document.documentElement.dataset.theme;

  return {
    title: `${t("nav.profile")} — ${SITE.name}`,
    description: t("nav.profile"),
    html: html`
<div class="profile">
  <div class="page-head"><h1 class="page-head__title">${t("nav.profile")}</h1></div>

  <div class="profile__top">
    <section class="panel profile-card" data-tone="lavender" aria-labelledby="who-title">
      <h2 class="sr-only" id="who-title">${t("profile.you")}</h2>
      <span class="profile-card__avatar" data-avatar aria-hidden="true">${name ? name.slice(0, 1).toUpperCase() : icon("user")}</span>
      <form class="profile-card__name" data-name-form>
        <label class="field__label" for="p-name">${t("form.author")}</label>
        <div class="inline-field">
          <input class="input" id="p-name" name="name" autocomplete="nickname" maxlength="40" value="${name}" placeholder="${t("form.authorPlaceholder")}">
          <button class="btn btn--primary" type="submit">${t("action.saveName")}</button>
        </div>
      </form>
      <div class="stats">
        <a class="stat" href="#mine"><span class="stat__label">${t("profile.added")}</span><span class="stat__value">${mineList.length}</span></a>
        <a class="stat" href="/saved"><span class="stat__label">${t("nav.saved")}</span><span class="stat__value" data-saved-total>${saved.size}</span></a>
      </div>
      <p class="profile-card__note">${icon("alert")}${t("profile.local")}</p>
    </section>

    <section class="panel settings" aria-labelledby="settings-title">
      <h2 class="panel__title" id="settings-title">${t("profile.settings")}</h2>
      <div class="setting">
        <span class="setting__label" id="s-lang">${t("profile.lang")}</span>
        <div class="segmented" role="group" aria-labelledby="s-lang">
          ${["mn", "en"].map((l) => html`<button class="segmented__btn" type="button" data-set-lang="${l}" lang="${l}" aria-pressed="${l === lang}">${l === "mn" ? "Монгол" : "English"}</button>`)}
        </div>
      </div>
      <div class="setting">
        <span class="setting__label" id="s-theme">${t("profile.theme")}</span>
        <div class="segmented" role="group" aria-labelledby="s-theme">
          ${["light", "dark"].map((th) => html`<button class="segmented__btn" type="button" data-set-theme="${th}" aria-pressed="${th === theme}">${icon(th === "light" ? "sun" : "moon")}${t(`theme.${th}`)}</button>`)}
        </div>
      </div>
    </section>
  </div>

  ${section(
    { id: "mine", title: t("profile.mine"), href: mineList.length ? "/recipe/new" : "", link: t("action.add") },
    mineList.length
      ? recipeGrid(mineList)
      : html`<div class="empty empty--inline">
          <div class="tile orb orb--icon" data-tone="peach" aria-hidden="true">${icon("book")}</div>
          <p class="empty__title">${t("profile.none")}</p>
          <a class="btn btn--accent btn--lg" href="/recipe/new">${t("action.add")}${icon("plus")}</a>
        </div>`,
  )}
</div>`,
  };
}
