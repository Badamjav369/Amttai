// The frame around every page: side rail (with the profile at its foot) · top bar · the page · footer.
// initAppShell starts what every page shares: the top bar's buttons, save hearts, cards on touch screens, and a
// message left by the page before (e.g. "Recipe added" after the form sends you to the new recipe).
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { ART_SPRITE } from "./art.js";
import { sideNav } from "./side-nav.js";
import { siteHeader, initSiteHeader } from "./site-header.js";
import { siteFooter } from "./site-footer.js";
import { initSaves, initRecipeCards } from "./recipe-card.js";
import { showFlash } from "./toast.js";

export const appShell = (page, path = location.pathname) => html`${ART_SPRITE}
<a class="skip" href="#main">${t("skip")}</a>
<div class="shell">
  ${sideNav(path)}
  <div class="shell__main"><div class="shell__inner">
    ${siteHeader()}
    <main id="main" tabindex="-1">${page}</main>
    ${siteFooter()}
  </div></div>
</div>`;

export function initAppShell() {
  initSiteHeader();
  initSaves();
  initRecipeCards();
  showFlash();
}
