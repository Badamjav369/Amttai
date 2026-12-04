// Recipe page behavior: the servings stepper rescales every amount, ticked steps fill the progress bar (the next one
// to do stands out), Follow the author, share (the phone's share sheet, or copy the link), a review (stars, words, a
// photo of the dish) and a report for other people's recipes, and delete for the person who added the recipe
// (editing is its own page).
import { t, tr } from "../../core/i18n.js";
import { scaleAmount } from "../../core/format.js";
import { deleteRecipe, reviewRecipe, unrateRecipe } from "../../core/api.js";
import { html } from "../../core/html.js";
import { PHOTO_TYPES, checkPhoto } from "../../core/recipe-rules.js";
import { icon } from "../../components/icons.js";
import { account, mine, saved } from "../../core/me.js";
import { signIn } from "../../components/sign-in.js";
import { toast } from "../../components/toast.js";
import { navigate } from "../../core/router.js";
import { confirmDialog } from "../../components/dialog.js";
import { amountText, reviewItem, COMMENT_MAX } from "../../views/recipe.js";
import { wireFollow } from "../../components/follow-button.js";
import { notReady } from "../../core/promo.js";

const MIN = 1;
const MAX = 20;

export function init({ data, signal }) {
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
  // the first step not done yet is the one to do now: it stands out (css .step.is-current)
  const items = steps.map((s) => s.closest(".step"));
  page.querySelector(".steps").addEventListener("change", () => { // every list of steps (one per subtitle)
    const n = steps.filter((s) => s.checked).length;
    const now = steps.findIndex((s) => !s.checked);
    items.forEach((li, i) => li.classList.toggle("is-current", i === now));
    done.textContent = n;
    bar.style.setProperty("--p", n / steps.length);
    page.querySelector(".steps").classList.toggle("is-done", n === steps.length);
    if (n === steps.length) toast(t("steps.done"), { icon: "check" });
  });

  // the author's Follow button
  const follow = page.querySelector("[data-follow]");
  if (follow) wireFollow(follow, r.authorId, signal);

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

  // ---------- review: pick the stars, write a few words, add a photo of the dish; one Send posts them together ----------
  const form = page.querySelector("[data-review-form]");
  if (form) {
    const stars = [...form.querySelectorAll("[data-star]")];
    const unrate = form.querySelector("[data-unrate]");
    const box = form.querySelector("[data-review-photo]");
    const input = form.querySelector("[data-review-input]");
    const submit = form.querySelector("[type=submit]");
    const error = form.querySelector("[data-review-error]");
    const list = page.querySelector("[data-review-list]");
    let mine = r.myReview; // what the server has
    let pick = mine?.stars ?? 0;
    let file = null; // a new photo, cropped, not sent yet
    let url = null;
    let removePhoto = false;

    const showError = (text) => {
      error.textContent = text ?? "";
      error.hidden = !text;
    };
    const drawStars = () =>
      stars.forEach((b, i) => {
        b.toggleAttribute("data-on", i < pick);
        b.setAttribute("aria-checked", String(i + 1 === pick));
        b.tabIndex = i + 1 === pick || (!pick && i === 0) ? 0 : -1; // a radio group: one stop, arrows inside
      });
    const drawPhoto = () => {
      const src = url ?? (removePhoto ? null : mine?.photo);
      box.hidden = !src;
      box.innerHTML = src ? html`<img src="${src}" alt=""><button class="icon-btn" type="button" data-review-unphoto aria-label="${t("form.photoRemove")}" title="${t("form.photoRemove")}">${icon("close")}</button>` : "";
    };
    const draw = () => {
      drawStars();
      drawPhoto();
      unrate.hidden = !mine;
      form.querySelector("[data-review-send]").textContent = t(mine ? "review.update" : "review.send");
    };
    const forgetFile = () => {
      if (url) URL.revokeObjectURL(url);
      file = url = null;
    };
    const shown = ({ rating, ratingCount }) => {
      page.querySelector("[data-rating]").textContent = rating != null ? rating.toFixed(1) : t("rating.none");
      const count = page.querySelector("[data-rating-count]");
      count.textContent = `(${ratingCount})`;
      count.hidden = !ratingCount;
    };
    // your review in the list, at the top (or gone)
    const drawMine = () => {
      list.querySelector(`[data-user="${account.user.id}"]`)?.remove();
      if (mine && (mine.comment || mine.photo)) {
        list.insertAdjacentHTML("afterbegin", String(reviewItem({ userId: account.user.id, name: account.user.name, avatar: account.user.photo, ...mine, at: new Date().toISOString() })));
      }
      page.querySelector("[data-review-count]").textContent = list.children.length;
    };
    const busy = (on) => {
      submit.disabled = on;
      submit.toggleAttribute("aria-busy", on);
    };

    stars.forEach((b, i) =>
      b.addEventListener("click", () => {
        if (!account.user) return signIn();
        pick = i + 1;
        showError(null);
        drawStars();
      }),
    );
    form.querySelector("[data-stars]").addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      pick = Math.min(5, Math.max(1, (pick || 0) + step));
      stars[pick - 1].focus();
      drawStars();
    });
    form.querySelector("[data-review-pick]").addEventListener("click", () => (account.user ? input.click() : signIn()));
    input.addEventListener("change", async () => {
      let chosen = input.files[0];
      input.value = "";
      showError(null);
      if (!chosen) return;
      if (PHOTO_TYPES.includes(chosen.type)) {
        busy(true); // until the cropped picture is ready
        try {
          chosen = await (await import("../../components/crop-dialog.js")).cropPhoto(chosen);
        } finally {
          busy(false);
        }
        if (!chosen) return;
      }
      const code = checkPhoto(chosen);
      if (code) return showError(t(`err.${code}`));
      forgetFile();
      file = chosen;
      url = URL.createObjectURL(chosen);
      removePhoto = false;
      drawPhoto();
    });
    box.addEventListener("click", (e) => {
      if (!e.target.closest("[data-review-unphoto]")) return;
      forgetFile();
      removePhoto = Boolean(mine?.photo);
      drawPhoto();
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!account.user) return signIn();
      const comment = form.elements.comment.value.trim();
      if (!pick) return showError(t("review.stars"));
      if ([...comment].length > COMMENT_MAX) return showError(t("err.too_long").replace("{max}", COMMENT_MAX));
      showError(null);
      busy(true);
      try {
        const answer = await reviewRecipe(r.id, { stars: pick, comment, photo: file, removePhoto });
        mine = answer.myReview;
        forgetFile();
        removePhoto = false;
        shown(answer);
        draw();
        drawMine();
        toast(t("rate.done"), { icon: "star" });
      } catch (err) {
        if (err.status === 401) return signIn();
        showError(err.fields?.photo ? t(`err.${err.fields.photo}`) : err.fields?.comment ? t("err.too_long").replace("{max}", COMMENT_MAX) : t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`));
      } finally {
        busy(false);
      }
    });

    unrate.addEventListener("click", async () => {
      busy(true);
      try {
        const answer = await unrateRecipe(r.id);
        mine = null;
        pick = 0;
        forgetFile();
        removePhoto = false;
        form.elements.comment.value = "";
        shown(answer);
        draw();
        drawMine();
        toast(t("rate.removed"), { icon: "check", muted: true });
      } catch {
        toast(t("problem.server"), { icon: "alert", muted: true });
      } finally {
        busy(false);
      }
    });
    draw();
  }

  page.querySelector("[data-report]")?.addEventListener("click", async () => {
    if (!account.user) return signIn();
    (await import("../../components/report-dialog.js")).openReportDialog(r.id);
  });

  page.querySelector("[data-promote]")?.addEventListener("click", async () => {
    if (!account.user) return signIn();
    const why = r.promo ? null : notReady(r); // a running place can always add time
    if (why) return toast(t(`plan.ready.${why}`), { icon: "alert", muted: true });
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
