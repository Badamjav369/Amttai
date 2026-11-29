// Page: /verify?token=… — the link in the "confirm your email" mail. It confirms the email right here, then says so.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { verifyEmail, getMe } from "../core/api.js";
import { account } from "../core/me.js";
import { icon } from "../components/icons.js";

// a link works once: asking again for the same token (the page drawn twice) reuses the first answer
const answers = new Map();
const confirm = (token) => {
  if (!answers.has(token)) {
    answers.set(
      token,
      verifyEmail(token).then(
        async () => {
          account.update(await getMe().catch(() => ({ user: null, saved: [], mine: [] }))); // this browser (and its other tabs) learn it is confirmed
          return true;
        },
        (err) => {
          if (err.status === 400) return false;
          answers.delete(token);
          throw err;
        },
      ),
    );
  }
  return answers.get(token);
};

export async function view() {
  const ok = await confirm(new URLSearchParams(location.search).get("token") ?? "");
  return {
    title: `${t(ok ? "verify.ok" : "verify.bad")} — ${SITE.name}`,
    description: t(ok ? "verify.ok" : "verify.bad"),
    html: html`
<section class="empty">
  <div class="tile orb orb--icon" data-tone="${ok ? "sage" : "peach"}" aria-hidden="true">${icon(ok ? "check" : "alert")}</div>
  <h1 class="empty__title">${t(ok ? "verify.ok" : "verify.bad")}</h1>
  ${ok ? "" : html`<p class="empty__text">${t("verify.badText")}</p>`}
  <div class="empty__actions">
    ${ok ? html`<a class="btn btn--primary" href="/recipe/new">${t("action.add")}${icon("plus")}</a>` : ""}
    <a class="btn btn--soft" href="${account.user && !ok ? "/profile" : "/"}">${t(account.user && !ok ? "nav.profile" : "nf.home")}</a>
  </div>
</section>`,
  };
}
