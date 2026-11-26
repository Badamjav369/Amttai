// Recipe page behavior: the servings stepper rescales every amount, ticked steps fill the progress bar, share
// (the phone's share sheet, or copy the link), and delete for the person who added the recipe.
import { t, tr } from "../../core/i18n.js";
import { scaleAmount } from "../../core/format.js";
import { deleteRecipe } from "../../core/api.js";
import { mine, saved } from "../../core/me.js";
import { toast, flashNext } from "../../components/toast.js";
import { confirmDialog } from "../../components/dialog.js";
import { amountText } from "../../views/recipe.js";

const MIN = 1;
const MAX = 20;

export function init({ data }) {
  const r = data.recipe;
  const page = document.querySelector(".recipe-page");

  // servings: every amount is worked out again from the recipe's own amounts (never from the last shown number)
  let servings = r.servings;
  const value = page.querySelector("[data-servings-value] span");
  const [less, more] = page.querySelectorAll("[data-servings]");
  const amounts = [...page.querySelectorAll(".check__amount")];
  const setServings = (n) => {
    servings = Math.min(MAX, Math.max(MIN, n));
    value.textContent = servings;
    less.disabled = servings === MIN;
    more.disabled = servings === MAX;
    amounts.forEach((el, i) => {
      const { amount, unit } = r.ingredients[i];
      el.textContent = amountText(scaleAmount(amount, r.servings, servings), unit);
    });
  };
  page.querySelector(".stepper").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-servings]");
    if (btn) setServings(servings + Number(btn.dataset.servings));
  });
  setServings(servings);

  // steps: how many are done, as a number and a bar (the bar moves with transform only)
  const steps = [...page.querySelectorAll(".step__input")];
  const done = page.querySelector("[data-progress-done]");
  const bar = page.querySelector(".progress__bar");
  page.querySelector(".step-list").addEventListener("change", () => {
    const n = steps.filter((s) => s.checked).length;
    done.textContent = n;
    bar.style.setProperty("--p", n / steps.length);
    if (n === steps.length) toast(t("steps.done"), { icon: "check" });
  });

  page.querySelector("[data-share]").addEventListener("click", async () => {
    const share = { title: tr(r.title), url: location.href };
    if (navigator.share) {
      try {
        return await navigator.share(share);
      } catch (err) {
        if (err.name === "AbortError") return; // the person closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(location.href);
      toast(t("share.copied"), { icon: "check" });
    } catch {
      toast(t("share.failed"), { icon: "alert", muted: true });
    }
  });

  const del = page.querySelector("[data-delete]");
  del?.addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: t("delete.title"),
      text: t("delete.text").replace("{title}", tr(r.title)),
      confirm: t("action.delete"),
      danger: true,
      iconName: "trash",
    });
    if (!ok) return;
    del.disabled = true;
    del.setAttribute("aria-busy", "true");
    try {
      await deleteRecipe(r.id, mine.token(r.id));
      mine.remove(r.id);
      if (saved.has(r.id)) saved.toggle(r.id);
      flashNext(t("delete.done"), "trash");
      location.replace("/profile");
    } catch (err) {
      del.disabled = false;
      del.removeAttribute("aria-busy");
      toast(t(err.status === 403 ? "delete.forbidden" : "delete.failed"), { icon: "alert", muted: true });
    }
  });
}
