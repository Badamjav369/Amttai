// The frame around every page: side rail (with the profile at its foot) · top bar · the page · footer.
import { t } from "../core/i18n.js";
import { ART_SPRITE } from "./art.js";
import { sideNav } from "./side-nav.js";
import { siteHeader, initSiteHeader } from "./site-header.js";
import { siteFooter } from "./site-footer.js";

export const appShell = (page) => `${ART_SPRITE}
<a class="skip" href="#main">${t("skip")}</a>
<div class="shell">
  ${sideNav()}
  <div class="shell__main"><div class="shell__inner">
    ${siteHeader()}
    <main id="main">${page}</main>
    ${siteFooter()}
  </div></div>
</div>`;

export function initAppShell() {
  initSiteHeader();
}
