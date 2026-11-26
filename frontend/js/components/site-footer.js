// The one footer, on every page.
import { SITE } from "../core/site.js";
import { brand } from "./site-header.js";

export const siteFooter = () => `
<footer class="site-footer">
  <div class="site-footer__bar">${brand()}<p>© ${SITE.year} ${SITE.name}</p></div>
</footer>`;
