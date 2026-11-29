// Page: /reset?token=… — the link in the "forgot password" mail: a new password, twice. features/reset/reset.js sends it.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";

const MAX = 128;

export async function view() {
  return {
    title: `${t("reset.title")} — ${SITE.name}`,
    description: t("reset.title"),
    html: html`
<div class="reset">
  <section class="panel reset__card" aria-labelledby="reset-title">
    <h1 class="auth__title" id="reset-title">${t("reset.title")}</h1>
    <form class="auth__form" novalidate>
      <div class="field">
        <input class="input" name="next" type="password" maxlength="${MAX}" autocomplete="new-password" placeholder="${t("profile.passwordNew")}" aria-label="${t("profile.passwordNew")}">
        <p class="field__error" data-error="next" hidden></p>
      </div>
      <div class="field">
        <input class="input" name="repeat" type="password" maxlength="${MAX}" autocomplete="new-password" placeholder="${t("profile.passwordRepeat")}" aria-label="${t("profile.passwordRepeat")}">
        <p class="field__error" data-error="repeat" hidden></p>
      </div>
      <p class="field__error" data-error="form" role="alert" hidden></p>
      <button class="link-btn" type="button" data-again hidden>${t("reset.again")}</button>
      <button class="btn btn--primary auth__submit" type="submit">${t("action.save")}</button>
    </form>
  </section>
</div>`,
  };
}
