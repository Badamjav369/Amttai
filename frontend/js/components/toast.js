// One small message at the bottom of the screen ("Saved", "Link copied"). It is a polite live region, so screen
// readers say it too. flashNext() keeps a message for the next page (after a redirect).
import { html } from "../core/html.js";
import { icon } from "./icons.js";

let box;
let hideTimer;

export function toast(text, { icon: name = "heart", muted = false } = {}) {
  if (!box) {
    box = document.createElement("div");
    box.className = "toast";
    box.setAttribute("role", "status");
    box.setAttribute("aria-live", "polite");
    document.body.append(box);
  }
  box.classList.toggle("toast--off", muted);
  box.innerHTML = html`<span class="toast__badge">${icon(name)}</span><span class="toast__text">${text}</span>`;
  box.classList.remove("is-on");
  void box.offsetWidth; // restart the slide-in
  box.classList.add("is-on");
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => box.classList.remove("is-on"), 2600);
}

export function flashNext(text, iconName) {
  try {
    sessionStorage.setItem("flash", JSON.stringify({ text, icon: iconName }));
  } catch {}
}

export function showFlash() {
  try {
    const flash = JSON.parse(sessionStorage.getItem("flash"));
    sessionStorage.removeItem("flash");
    if (flash?.text) setTimeout(() => toast(flash.text, { icon: flash.icon }), 300);
  } catch {}
}
