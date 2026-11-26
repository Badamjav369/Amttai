// Profile behavior: keep the name, switch language and theme, keep the saved count in step.
import { t, setLang } from "../../core/i18n.js";
import { setTheme } from "../../core/theme.js";
import { saved, myName, onMeChange } from "../../core/me.js";
import { toast } from "../../components/toast.js";

export function init() {
  const form = document.querySelector("[data-name-form]");
  const avatar = document.querySelector("[data-avatar]");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = form.elements.namedItem("name").value.trim();
    myName.set(name);
    if (name) avatar.textContent = name.slice(0, 1).toUpperCase();
    toast(t("profile.nameSaved"), { icon: "check" });
  });

  document.querySelector(".settings").addEventListener("click", (e) => {
    const l = e.target.closest("[data-set-lang]");
    if (l && l.getAttribute("aria-pressed") !== "true") return setLang(l.dataset.setLang);
    const th = e.target.closest("[data-set-theme]");
    if (!th) return;
    setTheme(th.dataset.setTheme);
    for (const b of document.querySelectorAll("[data-set-theme]")) b.setAttribute("aria-pressed", String(b === th));
  });
  // the top bar's theme button changes it too
  new MutationObserver(() => {
    for (const b of document.querySelectorAll("[data-set-theme]")) b.setAttribute("aria-pressed", String(b.dataset.setTheme === document.documentElement.dataset.theme));
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  const total = document.querySelector("[data-saved-total]");
  onMeChange(() => (total.textContent = saved.size));
}
