// Page: /auth/google — where Google sends the person back after "Sign in with Google" (core/google.js). Signs in and
// returns to the page they were on; if something went wrong, says so with a way back.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { finishGoogle } from "../core/google.js";
import { account } from "../core/me.js";
import { icon } from "../components/icons.js";
import { toast } from "../components/toast.js";

// the page can be drawn twice (sign-in redraws it): the first answer is kept
let job = null;

export async function view() {
  job ??= finishGoogle().catch(() => ({ back: "/", error: "google" }));
  const { back, me, error } = await job;
  if (me) {
    account.signedIn(me);
    queueMicrotask(async () => {
      job = null;
      const { navigate } = await import("../core/router.js");
      navigate(back, { replace: true });
      toast(t("auth.done"), { icon: "check" });
    });
  } else job = null;
  return {
    title: `${t(me ? "auth.done" : "auth.err.google")} — ${SITE.name}`,
    description: t("auth.google"),
    html: me
      ? html`<section class="empty" aria-busy="true"></section>`
      : html`
<section class="empty">
  <div class="tile orb orb--icon" data-tone="peach" aria-hidden="true">${icon("alert")}</div>
  <h1 class="empty__title">${t(error === "cancelled" ? "auth.google.cancelled" : "auth.err.google")}</h1>
  <div class="empty__actions"><a class="btn btn--soft" href="${back}">${t("action.back")}</a></div>
</section>`,
  };
}
