// A section: title on the left, "see all" link on the right, then the content you pass in.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { icon } from "./icons.js";

export const section = ({ id, title, href, link = t("action.seeAll"), level = 2 }, content) => html`
<section id="${id}" aria-labelledby="${id}-title">
  <div class="section-head">
    ${level === 1 ? html`<h1 class="section-head__title" id="${id}-title">${title}</h1>` : html`<h2 class="section-head__title" id="${id}-title">${title}</h2>`}
    ${href ? html`<a class="link-arrow" href="${href}">${link}${icon("arrow")}</a>` : ""}
  </div>
  ${content}
</section>`;
