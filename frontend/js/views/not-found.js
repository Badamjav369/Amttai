// Page component: any address that has no page yet.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { icon } from "../components/icons.js";
import { art } from "../components/art.js";

export const meta = { title: `${t("nf.meta")} — ${SITE.name}`, description: t("nf.desc") };

export const main = `
<section class="empty">
  <div class="tile orb" data-tone="peach" aria-hidden="true">${art("soup")}</div>
  <h1 class="empty__title">${t("nf.title")}</h1>
  <a class="btn btn--primary" href="/">${icon("arrow")}${t("nf.home")}</a>
</section>`;
