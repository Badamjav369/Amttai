// The top bar, on every page: language, theme, and the add-recipe button. On a phone the brand shows here too
// (the add button moves to the middle of the bottom bar).
import { SITE } from "../core/site.js";
import { t, otherLang, setLang } from "../core/i18n.js";
import { toggleTheme } from "../core/theme.js";
import { account } from "../core/me.js";
import { html } from "../core/html.js";
import { icon } from "./icons.js";
import { logo } from "./logo.js";
import { signIn } from "./sign-in.js";

// the name with its "tt" in the warm gradient: am·tt·ai
const wordmark = (name) => {
  const at = name.indexOf("tt");
  return at < 0 ? name : html`${name.slice(0, at)}<em>tt</em>${name.slice(at + 2)}`;
};
export const brand = () =>
  html`<a class="brand" href="/" aria-label="${SITE.name}"><span class="brand__mark">${logo()}</span><span class="brand__name">${wordmark(SITE.name)}</span></a>`;

export const siteHeader = () => html`
<header class="topbar">
  <span class="topbar__brand">${brand()}</span>
  <div class="topbar__tools">
    <button class="icon-btn lang-btn" type="button" data-lang="${otherLang}" lang="${otherLang}" aria-label="${otherLang.toUpperCase()} · ${t("lang.switch")}" title="${t("lang.switch")}">${otherLang.toUpperCase()}</button>
    <button class="icon-btn theme-toggle" type="button" data-theme-toggle aria-label="${t("theme.toggle")}"><span class="theme-toggle__moon">${icon("moon")}</span><span class="theme-toggle__sun">${icon("sun")}</span></button>
    <button class="btn btn--soft topbar__signin" type="button" data-signin${account.user ? html` hidden` : ""}>${t("auth.login")}</button>
    <a class="icon-btn icon-btn--accent topbar__add" data-spin href="/recipe/new" aria-label="${t("action.add")}" title="${t("action.add")}"><span class="topbar__add-label"${account.user ? "" : html` hidden`}>${t("action.add")}</span>${icon("plus")}</a>
  </div>
</header>`;

export function initSiteHeader() {
  document.querySelector(".topbar").addEventListener("click", (e) => {
    const lang = e.target.closest("[data-lang]");
    if (lang) return setLang(lang.dataset.lang);
    if (e.target.closest("[data-theme-toggle]")) toggleTheme();
    if (e.target.closest("[data-signin]")) signIn();
  });
}
