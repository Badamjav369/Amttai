// The "new achievement" window: the badge pops onto the screen with rays and confetti (the higher the level, the more
// of both), then waits for one tap. Native <dialog> like components/dialog.js (focus is trapped, Esc and a tap on the
// backdrop close it).
//   await celebrate(achievements)   // resolves when it is closed
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { medal, tierName, goal } from "./achievements.js";

const CONFETTI = [0, 8, 10, 16, 22, 30]; // by level

export function celebrate(list) {
  if (!list.length) return Promise.resolve();
  const opener = document.activeElement;
  const one = list.length === 1;
  const top = Math.max(...list.map((a) => a.level));
  const bits = Array.from({ length: CONFETTI[top] }, (_, i) => i);
  const dialog = document.createElement("dialog");
  dialog.className = "dialog dialog--win";
  dialog.setAttribute("aria-labelledby", "win-title");
  dialog.innerHTML = html`
    <form method="dialog" class="win" data-tone="${list[0].tone}" data-level="${top}">
      <div class="win__stage" aria-hidden="true">
        <span class="win__rays"></span>
        ${bits.map((i) => html`<i class="win__bit" style="--a:${(i * 360) / bits.length}deg"></i>`)}
        <span class="win__medals">${list.map((a) => medal(a))}</span>
      </div>
      <p class="win__label">${t("ach.new")}</p>
      <div id="win-title">${list.map((a) => html`<h2 class="dialog__title">${t(`ach.${a.id}`)}<span class="tier-chip" data-level="${a.level}">${tierName(a)}</span></h2>`)}</div>
      ${one && list[0].steps[list[0].level] ? html`<p class="dialog__text">${t("ach.next").replace("{goal}", goal(list[0], list[0].steps[list[0].level]))}</p>` : ""}
      <button class="btn btn--primary" value="ok" autofocus>${t("ach.ok")}</button>
    </form>`;
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (opener?.isConnected) opener.focus();
      resolve();
    });
    dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());
  });
}
