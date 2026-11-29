// Recipe page behavior: the servings stepper rescales every amount, ticked steps fill the progress bar, share
// (the phone's share sheet, or copy the link), stars and a report for other people's recipes, and delete for the
// person who added the recipe (editing is its own page).
import { t, tr } from "../../core/i18n.js";
import { scaleAmount } from "../../core/format.js";
import { deleteRecipe, rateRecipe, unrateRecipe } from "../../core/api.js";
import { account, mine, saved } from "../../core/me.js";
import { signIn } from "../../components/sign-in.js";
import { toast } from "../../components/toast.js";
import { navigate } from "../../core/router.js";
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

  // ---------- stars: one tap rates (a different star changes it), the link takes it back ----------
  const stars = [...page.querySelectorAll("[data-star]")];
  const unrate = page.querySelector("[data-unrate]");
  if (stars.length) {
    let mineStars = r.myRating ?? 0;
    const draw = () => {
      stars.forEach((b, i) => {
        b.toggleAttribute("data-on", i < mineStars);
        b.setAttribute("aria-checked", String(i + 1 === mineStars));
        b.tabIndex = i + 1 === mineStars || (!mineStars && i === 0) ? 0 : -1; // a radio group: one stop, arrows inside
      });
      unrate.hidden = !mineStars;
    };
    const shown = ({ rating, ratingCount }) => {
      page.querySelector("[data-rating]").textContent = rating != null ? rating.toFixed(1) : t("rating.none");
      const count = page.querySelector("[data-rating-count]");
      count.textContent = `(${ratingCount})`;
      count.hidden = !ratingCount;
    };
    const send = async (next) => {
      if (!account.user) return signIn();
      const before = mineStars;
      mineStars = next;
      draw();
      try {
        const answer = next ? await rateRecipe(r.id, next) : await unrateRecipe(r.id);
        mineStars = answer.myRating ?? 0;
        draw();
        shown(answer);
        toast(t(next ? "rate.done" : "rate.removed"), { icon: next ? "star" : "check", muted: !next });
      } catch (err) {
        mineStars = before;
        draw();
        if (err.status === 401) return signIn();
        toast(t("problem.server"), { icon: "alert", muted: true });
      }
    };
    draw();
    page.querySelector("[data-stars]").addEventListener("click", (e) => {
      const n = Number(e.target.closest("[data-star]")?.dataset.star);
      if (n && n !== mineStars) send(n);
    });
    page.querySelector("[data-stars]").addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const n = Math.min(5, Math.max(1, (mineStars || 0) + step));
      stars[n - 1].focus();
      if (n !== mineStars) send(n);
    });
    unrate.addEventListener("click", () => send(0));
  }

  page.querySelector("[data-report]")?.addEventListener("click", async () => {
    if (!account.user) return signIn();
    (await import("../../components/report-dialog.js")).openReportDialog(r.id);
  });

  page.querySelector("[data-promote]")?.addEventListener("click", async () => {
    if (!account.user) return signIn();
    const { openPromoDialog } = await import("../../components/promo-dialog.js");
    if (await openPromoDialog(r.id, r.promo ?? "vip")) await navigate(`/recipe/${r.id}`, { replace: true });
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
      await deleteRecipe(r.id);
      mine.remove(r.id);
      saved.drop(r.id);
      await navigate("/profile", { replace: true });
      toast(t("delete.done"), { icon: "trash" });
    } catch (err) {
      del.disabled = false;
      del.removeAttribute("aria-busy");
      toast(t(err.status === 403 ? "delete.forbidden" : "delete.failed"), { icon: "alert", muted: true });
    }
  });
}
