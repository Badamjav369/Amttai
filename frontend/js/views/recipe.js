// Page: one recipe (/recipe/<id>). The photo and the facts a cook decides on first (time, kcal, servings, price),
// then the ingredients (scaled to the servings you pick, ticked off as you go) beside the steps, then similar
// recipes. Behavior lives in features/recipe/recipe.js.
import { SITE } from "../core/site.js";
import { t, tr, lang } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipe, getRecipes } from "../core/api.js";
import { mine } from "../core/me.js";
import { formatAmount, splitMinutes } from "../core/format.js";
import { icon } from "../components/icons.js";
import { section } from "../components/section-head.js";
import { picture, recipeGrid, price } from "../components/recipe-card.js";

export const amountText = (amount, unit) => [formatAmount(amount), unit ? t(`unit.${unit}`) : ""].filter(Boolean).join(" ");

const minutesText = (minutes) => {
  const { h, m } = splitMinutes(minutes);
  return h ? `${h} ${t("unit.h")}${m ? ` ${m} ${t("unit.min")}` : ""}` : `${m} ${t("unit.min")}`;
};

const fact = (name, label, value, extra = "") => html`
<div class="fact">
  <dt class="fact__label">${icon(name)}${label}</dt>
  <dd class="fact__value">${value}${extra}</dd>
</div>`;

// similar recipes: same first category first, then the best rated; never this one
function similar(all, r, n = 4) {
  const others = all.filter((x) => x.id !== r.id);
  const score = (x) => (x.cats[0] === r.cats[0] ? 2 : x.cats.some((c) => r.cats.includes(c)) ? 1 : 0);
  return others.sort((a, b) => score(b) - score(a) || (b.rating ?? 0) - (a.rating ?? 0)).slice(0, n);
}

export async function view({ id }) {
  const [r, all] = await Promise.all([getRecipe(id), getRecipes().catch(() => [])]);
  const title = tr(r.title);
  const when = new Date(r.createdAt);
  // written by hand for Mongolian: not every browser has Mongolian date names
  const date = lang === "mn" ? `${when.getFullYear()} оны ${when.getMonth() + 1}-р сарын ${when.getDate()}` : new Intl.DateTimeFormat("en-GB", { year: "numeric", month: "long", day: "numeric" }).format(when);
  const isMine = Boolean(mine.token(r.id));
  const related = similar(all, r);

  return {
    title: `${title} — ${SITE.name}`,
    description: t("recipe.desc").replace("{title}", title).replace("{min}", r.minutes),
    data: { recipe: r },
    html: html`
<article class="recipe-page" data-tone="${r.tone}">
  <nav class="page-head crumbs" aria-label="${t("crumbs.label")}">
    <a href="/recipes">${t("nav.recipes")}</a>${icon("chevronRight")}<a href="/recipes?cat=${r.cats[0]}">${t(`filter.${r.cats[0]}`)}</a>
  </nav>

  <div class="recipe-hero">
    <figure class="recipe-hero__photo${r.photo ? " has-photo" : ""}">${picture(r, { lazy: false })}</figure>
    <div class="recipe-hero__body">
      <p class="recipe-hero__tags">${r.cats.map((c) => html`<a class="chip" href="/recipes?cat=${c}">${t(`filter.${c}`)}</a>`)}</p>
      <h1 class="recipe-hero__title">${title}</h1>
      <p class="recipe-hero__by">
        <span class="avatar avatar--sm" data-tone="${r.tone}" aria-hidden="true">${(r.author || SITE.name).slice(0, 1).toUpperCase()}</span>
        <span>${r.author ? html`<b>${r.author}</b>` : html`<b>${SITE.name}</b>`} · <time datetime="${r.createdAt}">${date}</time></span>
      </p>
      <dl class="facts">
        ${fact("clock", t("fact.time"), minutesText(r.minutes))}
        ${fact("flame", t("fact.kcal"), r.kcal != null ? `${r.kcal} ${t("unit.kcal")}` : "—")}
        ${fact("wallet", t("cost.label"), html`<span class="recipe-card__price" aria-hidden="true">${price(r.cost)}</span>`, html`<span class="sr-only">${t(`cost.${r.cost}`)}</span>`)}
        ${fact("star", t("fact.rating"), r.rating != null ? r.rating.toFixed(1) : t("rating.none"))}
      </dl>
      <div class="recipe-hero__actions">
        <button class="btn btn--accent save-btn" type="button" data-save="${r.id}" aria-pressed="false">
          ${icon("heart")}<span class="save-btn__off">${t("action.save")}</span><span class="save-btn__on">${t("save.done")}</span>
        </button>
        <button class="btn btn--soft" type="button" data-share>${icon("share")}${t("action.share")}</button>
        ${isMine ? html`<button class="btn btn--soft btn--danger" type="button" data-delete>${icon("trash")}${t("action.delete")}</button>` : ""}
      </div>
    </div>
  </div>

  <div class="recipe-body">
    <section class="panel ingredients" aria-labelledby="ingredients-title">
      <div class="panel__head">
        <h2 class="panel__title" id="ingredients-title">${t("recipe.ingredients")}</h2>
        <div class="stepper" role="group" aria-label="${t("fact.servings")}">
          <button class="stepper__btn" type="button" data-servings="-1" aria-label="${t("servings.less")}">${icon("minus")}</button>
          <output class="stepper__value" data-servings-value aria-live="polite">${icon("users")}<span>${r.servings}</span> ${t("unit.people")}</output>
          <button class="stepper__btn" type="button" data-servings="1" aria-label="${t("servings.more")}">${icon("plus")}</button>
        </div>
      </div>
      <ul class="checklist">
        ${r.ingredients.map(
          (i) => html`<li><label class="check">
            <input class="check__input" type="checkbox">
            <span class="check__box" aria-hidden="true">${icon("check")}</span>
            <span class="check__name">${tr(i.name)}</span>
            <span class="check__amount" data-amount="${i.amount ?? ""}" data-unit="${i.unit}">${amountText(i.amount, i.unit)}</span>
          </label></li>`,
        )}
      </ul>
    </section>

    <section class="panel steps" aria-labelledby="steps-title">
      <div class="panel__head">
        <h2 class="panel__title" id="steps-title">${t("recipe.steps")}</h2>
        <p class="progress" data-progress>
          <span class="progress__text" aria-live="polite"><b data-progress-done>0</b>/${r.steps.length}</span>
          <span class="progress__track" aria-hidden="true"><span class="progress__bar" style="--p:0"></span></span>
        </p>
      </div>
      <ol class="step-list">
        ${r.steps.map(
          (s, n) => html`<li class="step"><label class="step__label">
            <input class="step__input" type="checkbox">
            <span class="step__num" aria-hidden="true"><span>${n + 1}</span>${icon("check")}</span>
            <span class="step__text">${tr(s)}</span>
          </label></li>`,
        )}
      </ol>
    </section>
  </div>

  ${related.length ? section({ id: "similar", title: t("section.similar"), href: `/recipes?cat=${r.cats[0]}` }, recipeGrid(related)) : ""}
</article>`,
  };
}
