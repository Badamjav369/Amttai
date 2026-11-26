// Page: any address that has no page, and a recipe that does not exist (any more).
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { icon } from "../components/icons.js";
import { art } from "../components/art.js";

export async function view() {
  return {
    title: `${t("nf.meta")} — ${SITE.name}`,
    description: t("nf.desc"),
    html: html`
<section class="empty">
  <div class="tile orb" data-tone="peach" aria-hidden="true">${art("soup")}</div>
  <h1 class="empty__title">${t("nf.title")}</h1>
  <p class="empty__text">${t("nf.desc")}</p>
  <div class="empty__actions">
    <a class="btn btn--primary" href="/recipes">${icon("book")}${t("action.browse")}</a>
    <a class="btn btn--soft" href="/">${t("nf.home")}</a>
  </div>
</section>`,
  };
}
