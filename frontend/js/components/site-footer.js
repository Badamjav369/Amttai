// The one footer, on every page.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { brand } from "./site-header.js";

export const siteFooter = () => html`
<footer class="site-footer">
  <div class="site-footer__bar">
    ${brand()}
    <nav class="site-footer__links" aria-label="${t("footer.label")}">
      <a href="/recipes">${t("nav.recipes")}</a><a href="/recipe/new">${t("action.add")}</a><a href="/saved">${t("nav.saved")}</a><a href="/profile">${t("nav.profile")}</a>
    </nav>
    <p>© ${SITE.year} ${SITE.name}</p>
  </div>
</footer>`;
