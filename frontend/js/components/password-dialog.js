// The password window: a small window over the profile (the page behind it is blurred, like the sign-in window).
// The current password is asked unless the account has none yet (it signed up with Google). Native <dialog>.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { changePassword } from "../core/api.js";
import { account } from "../core/me.js";
import { icon } from "./icons.js";
import { toast } from "./toast.js";

const MAX = 128;
const MESSAGE = { required: "err.required", too_short: "auth.err.short", too_long: "err.too_long", wrong: "profile.err.wrong", match: "profile.err.match" };

export function openPasswordDialog() {
  const opener = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.className = "dialog dialog--auth";
  dialog.setAttribute("aria-labelledby", "pw-title");
  dialog.innerHTML = html`
    <div class="dialog__box auth">
      <button class="icon-btn auth__close" type="button" data-close aria-label="${t("action.cancel")}">${icon("close")}</button>
      <h2 class="auth__title" id="pw-title">${t("profile.password")}</h2>
      <form class="auth__form" novalidate>
        ${account.user.hasPassword
          ? html`<div class="field">
          <input class="input" name="current" type="password" maxlength="${MAX}" autocomplete="current-password" placeholder="${t("profile.passwordCurrent")}" aria-label="${t("profile.passwordCurrent")}">
          <p class="field__error" data-error="current" hidden></p>
        </div>`
          : ""}
        <div class="field">
          <input class="input" name="next" type="password" maxlength="${MAX}" autocomplete="new-password" placeholder="${t("profile.passwordNew")}" aria-label="${t("profile.passwordNew")}">
          <p class="field__error" data-error="next" hidden></p>
        </div>
        <div class="field">
          <input class="input" name="repeat" type="password" maxlength="${MAX}" autocomplete="new-password" placeholder="${t("profile.passwordRepeat")}" aria-label="${t("profile.passwordRepeat")}">
          <p class="field__error" data-error="repeat" hidden></p>
        </div>
        <button class="btn btn--primary auth__submit" type="submit">${t("action.save")}</button>
      </form>
    </div>`;
  document.body.append(dialog);

  const form = dialog.querySelector("form");
  const submit = form.querySelector("[type=submit]");
  const showError = (key, text) => {
    const p = dialog.querySelector(`[data-error="${key}"]`);
    if (!p) return;
    p.textContent = text ?? "";
    p.hidden = !text;
    form.elements.namedItem(key)?.toggleAttribute("aria-invalid", Boolean(text));
  };
  const text = (code) => t(MESSAGE[code] ?? "err.invalid").replace("{max}", MAX);

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) dialog.close("cancel"); // the dark area around it too
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { current, next, repeat } = form.elements;
    for (const key of ["current", "next", "repeat"]) showError(key, null);
    if (current && !current.value) return showError("current", text("required"));
    if (next.value.length < 8) return showError("next", text("too_short"));
    if (repeat.value !== next.value) return showError("repeat", text("match"));
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    try {
      account.update(await changePassword(current?.value ?? "", next.value));
      dialog.close("ok");
      toast(t("profile.passwordDone"), { icon: "check" });
    } catch (err) {
      submit.disabled = false;
      submit.removeAttribute("aria-busy");
      const fields = err.fields ?? {};
      if (fields.current || fields.next) {
        for (const key of ["current", "next"]) if (fields[key]) showError(key, text(fields[key]));
      } else showError("next", t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`));
    }
  });

  dialog.showModal();
  form.elements.namedItem(form.elements.namedItem("current") ? "current" : "next").focus();
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus();
  });
}
