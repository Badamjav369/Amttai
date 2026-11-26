// A confirmation before anything that cannot be undone. Native <dialog> + showModal(): focus moves into it and is
// trapped there, Esc cancels without doing anything, and focus goes back to the button that opened it.
// The text says what will happen, to what, and that it cannot be undone (no bare "OK / Cancel").
//   if (await confirmDialog({ title, text, confirm: "Delete", danger: true })) …
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { icon } from "./icons.js";

export function confirmDialog({ title, text, confirm, danger = false, iconName = "alert" }) {
  const opener = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.className = "dialog";
  dialog.setAttribute("aria-labelledby", "dialog-title");
  dialog.setAttribute("aria-describedby", "dialog-text");
  dialog.innerHTML = html`
    <form method="dialog" class="dialog__box">
      <span class="dialog__icon${danger ? " is-danger" : ""}" aria-hidden="true">${icon(iconName)}</span>
      <h2 class="dialog__title" id="dialog-title">${title}</h2>
      <p class="dialog__text" id="dialog-text">${text}</p>
      <div class="dialog__actions">
        <button class="btn btn--soft" value="cancel" autofocus>${t("action.cancel")}</button>
        <button class="btn ${danger ? "btn--danger-solid" : "btn--primary"}" value="ok">${confirm}</button>
      </div>
    </form>`;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "ok");
      dialog.remove();
      if (opener?.isConnected) opener.focus();
    });
    // a click on the dark backdrop (outside the box) cancels too
    dialog.addEventListener("click", (e) => e.target === dialog && dialog.close("cancel"));
  });
}
