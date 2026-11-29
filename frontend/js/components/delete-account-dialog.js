// "Delete my account": a small window that asks for the password again (or the email, for an account that has none:
// it signed up with Google). Then everything personal goes (backend/profile.js) and the visitor is a guest on the home page.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { deleteAccount } from "../core/api.js";
import { account } from "../core/me.js";
import { navigate } from "../core/router.js";
import { icon } from "./icons.js";
import { toast } from "./toast.js";

export function openDeleteAccountDialog() {
  const opener = document.activeElement;
  const user = account.user;
  const key = user.hasPassword ? "current" : "email";
  const dialog = document.createElement("dialog");
  dialog.className = "dialog dialog--auth";
  dialog.setAttribute("aria-labelledby", "del-title");
  dialog.setAttribute("aria-describedby", "del-text");
  dialog.innerHTML = html`
    <div class="dialog__box auth">
      <button class="icon-btn auth__close" type="button" data-close aria-label="${t("action.cancel")}">${icon("close")}</button>
      <h2 class="auth__title" id="del-title">${t("account.delete")}</h2>
      <p class="dialog__text" id="del-text">${t("account.text")}</p>
      <form class="auth__form" novalidate>
        <div class="field">
          ${user.hasPassword
            ? html`<input class="input" name="current" type="password" maxlength="128" autocomplete="current-password" placeholder="${t("profile.passwordCurrent")}" aria-label="${t("profile.passwordCurrent")}">`
            : html`<input class="input" name="email" type="email" maxlength="254" autocomplete="off" placeholder="${t("account.email")}" aria-label="${t("account.email")}">`}
          <p class="field__error" data-error="field" hidden></p>
        </div>
        <button class="btn btn--danger-solid auth__submit" type="submit">${t("account.delete")}</button>
      </form>
    </div>`;
  document.body.append(dialog);

  const form = dialog.querySelector("form");
  const submit = form.querySelector("[type=submit]");
  const showError = (text) => {
    const p = dialog.querySelector('[data-error="field"]');
    p.textContent = text ?? "";
    p.hidden = !text;
    form.elements.namedItem(key).toggleAttribute("aria-invalid", Boolean(text));
  };
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) dialog.close("cancel");
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError(null);
    const value = form.elements.namedItem(key).value;
    if (!value.trim()) return showError(t("err.required"));
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    try {
      await deleteAccount({ [key]: value });
      dialog.close("ok");
      await navigate("/", { replace: true });
      account.signedOut();
      toast(t("account.done"), { icon: "trash" });
    } catch (err) {
      submit.disabled = false;
      submit.removeAttribute("aria-busy");
      if (err.fields?.[key]) showError(t(key === "email" ? "account.err.email" : "profile.err.wrong"));
      else showError(t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`));
    }
  });

  dialog.showModal();
  form.elements.namedItem(key).focus();
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (opener?.isConnected && dialog.returnValue !== "ok") opener.focus();
  });
}
