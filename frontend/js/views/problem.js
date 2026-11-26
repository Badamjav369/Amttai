// Page: the data could not be loaded (offline, the server is down, it took too long). Says which, and offers to
// try again: the button reloads this same address.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { icon } from "../components/icons.js";
import { art } from "../components/art.js";

export function view(err) {
  const kind = ["network", "timeout"].includes(err?.code) ? err.code : "server";
  return {
    title: `${t("problem.title")} — ${SITE.name}`,
    description: t("problem.title"),
    html: html`
<section class="empty" role="alert">
  <div class="tile orb" data-tone="berry" aria-hidden="true">${art("tomato")}</div>
  <h1 class="empty__title">${t("problem.title")}</h1>
  <p class="empty__text">${t(`problem.${kind}`)}</p>
  <div class="empty__actions">
    <a class="btn btn--primary" href="${location.pathname + location.search}">${icon("refresh")}${t("problem.retry")}</a>
    <a class="btn btn--soft" href="/">${t("nf.home")}</a>
  </div>
</section>`,
  };
}
