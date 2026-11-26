// A section: title on the left, "see all" link on the right, then the content you pass in.
import { t } from "../core/i18n.js";
import { icon } from "./icons.js";

export const section = ({ id, title, href, link = t("action.seeAll") }, content) => `
<section id="${id}">
  <div class="section-head">
    <h2 class="section-head__title">${title}</h2>
    ${href ? `<a class="link-arrow" href="${href}">${link}${icon("arrow")}</a>` : ""}
  </div>
  ${content}
</section>`;
