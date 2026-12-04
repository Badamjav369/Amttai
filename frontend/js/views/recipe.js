// Page: one recipe (/recipe/<id>). The photo (VIP / Онцлох get a seal and a golden or orange frame), the cook's short
// word about the dish under its name (only when they wrote one), the author
// (photo in their achievement frame, name, title, Follow), the facts a cook decides on first (time, kcal, ingredients,
// rating), then the ingredients (scaled to the servings you pick, ticked off as you go) beside the steps (the one to do
// now stands out, times are marked), then the reviews (stars, words, a photo of the dish someone made from it) with
// the form to write one (not on your own recipe), then similar recipes. Behavior lives in features/recipe/recipe.js.
import { SITE } from "../core/site.js";
import { t, tr, lang } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipe, getRecipes, getPerson } from "../core/api.js";
import { account, mine } from "../core/me.js";
import { formatAmount, splitMinutes, groupBySection } from "../core/format.js";
import { achievementsOf } from "../core/achievements.js";
import { byline } from "../components/profile-hero.js";
import { followButton } from "../components/follow-button.js";
import { icon } from "../components/icons.js";
import { section } from "../components/section-head.js";
import { picture, recipeGrid, promoSeal, starsGlow } from "../components/recipe-card.js";
import { avatarContent } from "../components/avatar.js";

export const COMMENT_MAX = 500; // backend/feedback.js
export const amountText = (amount, unit) => [formatAmount(amount), unit ? t(`unit.${unit}`) : ""].filter(Boolean).join(" ");

const minutesText = (minutes) => {
  const { h, m } = splitMinutes(minutes);
  return h ? `${h} ${t("unit.h")}${m ? ` ${m} ${t("unit.min")}` : ""}` : `${m} ${t("unit.min")}`;
};

// one tile: a coloured icon (the same as the home page's numbers, .stat-icon), the value big, its name under it
const fact = (name, tone, label, value, extra = "", glow = "") => html`
<div class="fact" data-tone="${tone}"${glow ? html` data-stars="${glow}"` : ""}>
  <dt class="fact__label"><span class="stat-icon" data-tone="${tone}">${icon(name, name === "star")}</span><span>${label}</span></dt>
  <dd class="fact__value">${value}${extra}</dd>
</div>`;

// the times in a step ("15–18 минут", "3–4 minutes") stand out, so a cook glancing at the screen finds them
const TIME = /(\d+(?:[.,]\d+)?(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?\s*(?:(?:минут|мин|цаг|секунд|сек)\p{L}*|(?:minutes?|mins?|hours?|hrs?|seconds?|secs?)(?!\p{L})))/giu;
const withTimes = (text) => text.split(TIME).map((part, i) => (i % 2 ? html`<span class="step__time">${icon("clock")}${part}</span>` : part));

// a date as words; written by hand for Mongolian: not every browser has Mongolian date names
const dateText = (iso) => {
  const when = new Date(iso);
  return lang === "mn" ? `${when.getFullYear()} оны ${when.getMonth() + 1}-р сарын ${when.getDate()}` : new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long", day: "numeric" }).format(when);
};

// stars as five small icons (n of them lit)
const starRow = (n) => html`<span class="review__stars" role="img" aria-label="${t("rate.stars").replace("{n}", n)}">${[1, 2, 3, 4, 5].map((k) => html`<span class="${k <= n ? "" : "is-off"}">${icon("star", true)}</span>`)}</span>`;

// one review in the list: who (a link to their page), stars, when, what they wrote, the photo of the dish they made
export const reviewItem = (v) => html`<li class="review" data-user="${v.userId}">
  <a class="avatar review__avatar" href="/people/${v.userId}" tabindex="-1" aria-hidden="true">${avatarContent({ name: v.name, photo: v.avatar })}</a>
  <div class="review__body">
    <p class="review__head"><a class="review__name" href="/people/${v.userId}">${v.name}</a>${starRow(v.stars)}<time datetime="${v.at}">${dateText(v.at)}</time></p>
    ${v.comment ? html`<p class="review__text">${v.comment}</p>` : ""}
    ${v.photo ? html`<a class="review__photo" href="${v.photo}" target="_blank" rel="noopener"><img src="${v.photo}" alt="${t("review.photoOf").replace("{name}", v.name)}" loading="lazy" decoding="async"></a>` : ""}
  </div>
</li>`;

// similar recipes: same first category first, then the best rated; never this one
function similar(all, r, n = 4) {
  const others = all.filter((x) => x.id !== r.id);
  const score = (x) => (x.cats[0] === r.cats[0] ? 2 : x.cats.some((c) => r.cats.includes(c)) ? 1 : 0);
  return others.sort((a, b) => score(b) - score(a) || (b.rating ?? 0) - (a.rating ?? 0)).slice(0, n);
}

export async function view({ id }) {
  const [r, all] = await Promise.all([getRecipe(id), getRecipes().catch(() => [])]);
  // the author's achievements give their frame and title (from their recipes and followers, like their own page)
  const author = r.author && r.authorId ? await getPerson(r.authorId).catch(() => null) : null;
  const authorAchievements = achievementsOf(author ? { recipes: author.recipes, followers: author.person.followerCount } : {});
  const title = tr(r.title);
  const date = dateText(r.createdAt);
  const isMine = mine.has(r.id);
  const related = similar(all, r);

  return {
    title: `${title} — ${SITE.name}`,
    description: r.about ? tr(r.about) : t("recipe.desc").replace("{title}", title).replace("{min}", r.minutes),
    data: { recipe: r },
    html: html`
<article class="recipe-page" data-tone="${r.tone}">
  <nav class="page-head crumbs" aria-label="${t("crumbs.label")}">
    <button class="icon-btn" type="button" data-back="/recipes" aria-label="${t("action.back")}" title="${t("action.back")}">${icon("chevronLeft")}</button><a href="/recipes">${t("nav.recipes")}</a>${icon("chevronRight")}<a href="/recipes?cat=${r.cats[0]}">${t(`filter.${r.cats[0]}`)}</a>
  </nav>

  <div class="recipe-hero${r.promo ? ` recipe-hero--${r.promo}` : ""}">
    <figure class="recipe-hero__photo${r.photo ? " has-photo" : ""}">${picture(r, { lazy: false })}${r.promo ? promoSeal(r.promo) : ""}</figure>
    <div class="recipe-hero__body">
      <p class="recipe-hero__cats">${r.cats.map((c) => html`<a href="/recipes?cat=${c}">${t(`filter.${c}`)}</a>`)}</p>
      <h1 class="recipe-hero__title">${title}</h1>
      ${r.about ? html`<p class="recipe-hero__about">${tr(r.about)}</p>` : ""}
      <div class="recipe-hero__author">
        ${byline({ id: r.author ? r.authorId : null, name: r.author || SITE.name, photo: r.authorPhoto }, authorAchievements, html`<time datetime="${r.createdAt}">${date}</time>`)}
        ${r.author && r.authorId && !isMine && account.user?.id !== r.authorId ? followButton(r.authorId) : ""}
      </div>
      <dl class="facts">
        ${fact("clock", "sky", t("fact.time"), minutesText(r.minutes))}
        ${fact("flame", "orange", t("fact.kcal"), r.kcal != null ? `${r.kcal} ${t("unit.kcal")}` : "—")}
        ${fact("leaf", "green", t("recipe.ingredients"), r.ingredients.length)}
        ${fact("star", "gold", t("fact.rating"), html`<span data-rating>${r.rating != null ? r.rating.toFixed(1) : t("rating.none")}</span>`, html` <span class="fact__more" data-rating-count${r.ratingCount ? "" : " hidden"}>(${r.ratingCount})</span>`, starsGlow(r))}
      </dl>
      <div class="recipe-hero__actions">
        <button class="btn btn--accent save-btn" type="button" data-save="${r.id}" aria-pressed="false">
          ${icon("heart")}<span class="save-btn__off">${t("action.save")}</span><span class="save-btn__on">${t("save.done")}</span>
        </button>
        <button class="btn btn--soft" type="button" data-share>${icon("share")}${t("action.share")}</button>
        ${isMine ? "" : html`<button class="icon-btn" type="button" data-report aria-label="${t("report.open")}" title="${t("report.open")}">${icon("flag")}</button>`}
      </div>
      ${isMine
        ? html`<div class="recipe-hero__owner">
        <button class="btn btn--small btn--promo" type="button" data-promote>${icon("crown")}${t("plan.open")}</button>
        <a class="btn btn--soft btn--small" href="/recipe/${r.id}/edit">${icon("edit")}${t("action.edit")}</a>
        <button class="btn btn--soft btn--small btn--danger" type="button" data-delete>${icon("trash")}${t("action.delete")}</button>
      </div>`
        : ""}
    </div>
  </div>

  <div class="recipe-body">
    <section class="panel ingredients" aria-labelledby="ingredients-title">
      <div class="panel__head">
        <h2 class="panel__title" id="ingredients-title">${t("recipe.ingredients")}<span class="panel__count">${r.ingredients.length}</span></h2>
        <div class="stepper" role="group" aria-label="${t("fact.servings")}">
          <button class="stepper__btn" type="button" data-servings="-1" aria-label="${t("servings.less")}">${icon("minus")}</button>
          <output class="stepper__value" data-servings-value aria-live="polite">${icon("users")}<span>${r.servings}</span> ${t("unit.people")}</output>
          <button class="stepper__btn" type="button" data-servings="1" aria-label="${t("servings.more")}">${icon("plus")}</button>
        </div>
      </div>
      ${groupBySection(r.ingredients).map(
        (g) => html`${g.section ? html`<h3 class="list-section">${tr(g.section)}</h3>` : ""}
      <ul class="checklist">
        ${g.rows.map(
          (i) => html`<li><label class="check">
            <input class="check__input" type="checkbox">
            <span class="check__box" aria-hidden="true">${icon("check")}</span>
            <span class="check__name">${tr(i.name)}</span>
            <span class="check__amount" data-amount="${i.amount ?? ""}" data-unit="${i.unit}">${amountText(i.amount, i.unit)}</span>
          </label></li>`,
        )}
      </ul>`,
      )}
    </section>

    <section class="panel steps" aria-labelledby="steps-title">
      <div class="panel__head">
        <h2 class="panel__title" id="steps-title">${t("recipe.steps")}</h2>
        <p class="progress" data-progress>
          <span class="progress__text" aria-live="polite"><b data-progress-done>0</b>/${r.steps.length}</span>
        </p>
        <span class="progress__track" aria-hidden="true"><span class="progress__bar" style="--p:0"></span></span>
      </div>
      ${groupBySection(r.steps).map(
        (g, k) => html`${g.section ? html`<h3 class="list-section">${tr(g.section)}</h3>` : ""}
      <ol class="step-list">
        ${g.rows.map(
          (s, n) => html`<li class="step${k === 0 && n === 0 ? " is-current" : ""}"><label class="step__label">
            <input class="step__input" type="checkbox">
            <span class="step__num" aria-hidden="true"><span>${n + 1}</span>${icon("check")}</span>
            <span class="step__text">${withTimes(tr(s))}</span>
          </label></li>`,
        )}
      </ol>`,
      )}
    </section>
  </div>

  <section class="panel reviews" aria-labelledby="reviews-title">
    <div class="panel__head">
      <h2 class="panel__title" id="reviews-title">${t("review.title")}<span class="panel__count" data-review-count>${(r.reviews ?? []).length}</span></h2>
    </div>
    ${isMine
      ? ""
      : html`<form class="review-form" data-review-form novalidate>
      <div class="review-form__top">
        <p class="review-form__title" id="rate-title">${t("rate.title")}</p>
        <div class="stars" role="radiogroup" aria-labelledby="rate-title" data-stars>
          ${[1, 2, 3, 4, 5].map((n) => html`<button class="stars__btn" type="button" role="radio" aria-checked="false" data-star="${n}" aria-label="${t("rate.stars").replace("{n}", n)}">${icon("star", true)}</button>`)}
        </div>
      </div>
      <textarea class="input review-form__text" name="comment" rows="3" maxlength="${COMMENT_MAX}" placeholder="${t("review.placeholder")}" aria-label="${t("review.title")}">${r.myReview?.comment ?? ""}</textarea>
      <div class="review-form__row">
        <div class="review-form__photo" data-review-photo hidden></div>
        <button class="btn btn--soft btn--small" type="button" data-review-pick>${icon("image")}${t("review.photo")}</button>
        <input type="file" hidden data-review-input accept="image/jpeg,image/png,image/webp,image/avif">
        <span class="review-form__grow"></span>
        <button class="link-btn" type="button" data-unrate hidden>${t("rate.remove")}</button>
        <button class="btn btn--accent btn--small" type="submit">${icon("check")}<span data-review-send>${t(r.myReview ? "review.update" : "review.send")}</span></button>
      </div>
      <p class="field__error" data-review-error role="alert" hidden></p>
    </form>`}
    <ul class="review-list" data-review-list>${(r.reviews ?? []).map(reviewItem)}</ul>
  </section>

  ${related.length ? section({ id: "similar", title: t("section.similar"), href: `/recipes?cat=${r.cats[0]}` }, recipeGrid(related)) : ""}
</article>`,
  };
}
