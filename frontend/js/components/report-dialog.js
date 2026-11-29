// "Report this recipe": a small window with a reason and an optional note. Sent to the team (backend/feedback.js);
// one report per person per recipe. Opens over the recipe page like the other small windows (css: .dialog--auth).
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { reportRecipe } from "../core/api.js";
import { icon } from "./icons.js";
import { toast } from "./toast.js";

const REASONS = ["spam", "offensive", "wrong", "copied", "other"];

export function openReportDialog(id) {
  const opener = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.className = "dialog dialog--auth";
  dialog.setAttribute("aria-labelledby", "report-title");
  dialog.innerHTML = html`
    <div class="dialog__box auth">
      <button class="icon-btn auth__close" type="button" data-close aria-label="${t("action.cancel")}">${icon("close")}</button>
      <h2 class="auth__title" id="report-title">${t("report.title")}</h2>
      <form class="auth__form" novalidate>
        <div class="field">
          <select class="input" name="reason" aria-label="${t("report.reason")}">
            <option value="">${t("report.pick")}</option>
            ${REASONS.map((r) => html`<option value="${r}">${t(`report.${r}`)}</option>`)}
          </select>
          <p class="field__error" data-error="reason" hidden></p>
        </div>
        <div class="field">
          <textarea class="input" name="note" rows="3" maxlength="300" placeholder="${t("report.note")}" aria-label="${t("report.note")}"></textarea>
        </div>
        <p class="field__error" data-error="form" role="alert" hidden></p>
        <button class="btn btn--primary auth__submit" type="submit">${t("report.send")}</button>
      </form>
    </div>`;
  document.body.append(dialog);

  const form = dialog.querySelector("form");
  const submit = form.querySelector("[type=submit]");
  const showError = (key, text) => {
    const p = dialog.querySelector(`[data-error="${key}"]`);
    p.textContent = text ?? "";
    p.hidden = !text;
    form.elements.namedItem(key)?.toggleAttribute("aria-invalid", Boolean(text));
  };

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) dialog.close("cancel");
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    showError("reason", null);
    showError("form", null);
    const { reason, note } = form.elements;
    if (!reason.value) return showError("reason", t("err.required"));
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    try {
      await reportRecipe(id, reason.value, note.value);
      dialog.close("ok");
      toast(t("report.done"), { icon: "check" });
    } catch (err) {
      submit.disabled = false;
      submit.removeAttribute("aria-busy");
      showError("form", t(err.status === 429 ? "auth.err.many" : `problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`));
    }
  });

  dialog.showModal();
  form.elements.reason.focus();
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus();
  });
}
