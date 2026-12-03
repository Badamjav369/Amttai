// Page: home. Loads the recipes, returns the markup; behavior lives in features/home/home.js.
// What it shows (and only this): the banner, the categories (they open the Recipes page), the paid row (today's VIP
// first, up to 4), quick meals (8); on the side today's pick (one recipe, pick again by meal) and the best cooks.
// A recipe is never shown twice in the main column.
import { SITE } from "../core/site.js";
import { t, tr } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipes, getCooks } from "../core/api.js";
import { setPodium } from "../core/podium.js";
import { paidInTurn, FEATURED_ON_HOME } from "../core/promo.js";
import { icon } from "../components/icons.js";
import { section } from "../components/section-head.js";
import { searchBar } from "../components/search-bar.js";
import { categoryRow } from "../components/category-card.js";
import { recipeGrid, picture, rating } from "../components/recipe-card.js";
import { rankFrame, rankChip } from "../components/rank.js";
import { followButton } from "../components/follow-button.js";
import { account } from "../core/me.js";
import { CATEGORIES, tagsOf } from "../data/categories.js";

// Today's pick (the side): one of the best-rated recipes with a photo, a different one each day; "Another" and the meal
// chips pick again (features/home/home.js).
export function featuredToday(pool, now = new Date()) {
  const top = pool
    .filter((r) => r.photo && r.rating != null)
    .sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id))
    .slice(0, 5);
  if (!top.length) return null;
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
  return top[day % top.length];
}
export const MEALS = ["all", "breakfast", "lunch", "dinner"];

// the picked recipe: its photo, name and the facts that decide (time, kcal, rating)
export const pickCard = (r) => html`<a class="suggest__card" href="/recipe/${r.id}" data-tone="${r.tone}" data-id="${r.id}">
  <span class="suggest__photo">${picture(r, { lazy: false })}</span>
  <span class="suggest__body">
    <span class="suggest__name">${tr(r.title)}</span>
    <span class="suggest__meta"><span>${icon("clock")}${r.minutes} ${t("unit.min")}</span>${r.kcal != null ? html`<span>${icon("flame")}${r.kcal} ${t("unit.kcal")}</span>` : ""}${rating(r, "suggest__rating")}</span>
  </span>
</a>`;

const suggester = (r) => html`<section class="panel suggest" aria-labelledby="suggest-title" data-suggest>
  <h2 class="suggest__title" id="suggest-title">${icon("sparkle")}${t("pick.title")}</h2>
  <div class="segmented suggest__meals" role="group" aria-label="${t("pick.title")}">
    ${MEALS.map((m) => html`<button class="segmented__btn" type="button" data-meal="${m}" aria-pressed="${m === "all"}">${t(m === "all" ? "filter.all" : `pick.${m}`)}</button>`)}
  </div>
  <div class="suggest__stage" data-suggest-stage aria-live="polite">${r ? pickCard(r) : ""}</div>
  <button class="btn suggest__again" type="button" data-suggest-again><span class="suggest__dice">${icon("dice")}</span>${t("pick.again")}</button>
</section>`;

// the best: place, photo in their rank setting, name in the metal of their place (gold, silver, bronze for the first
// three), rank, level, Follow (components/follow-button.js)
const topCooks = (cooks) => html`<section class="panel cooks" aria-labelledby="cooks-title">
  <h2 class="suggest__title" id="cooks-title">${icon("crown")}${t("cooks.title")}</h2>
  <ol class="cooks__list">
    ${cooks.map(
      (c, i) => html`<li class="cook" data-place="${i + 1}">
      ${i < 3 ? html`<span class="cook__place cook__place--cup" data-place="${i + 1}"><i class="cook__cup" aria-hidden="true"></i><b>${i + 1}</b></span>` : html`<span class="cook__place" data-place="${i + 1}">${i + 1}</span>`}
      <a class="cook__face" href="/people/${c.id}" tabindex="-1" aria-hidden="true">${rankFrame(c.rank ?? 0, c)}</a>
      <span class="cook__text"><a class="cook__name" href="/people/${c.id}">${c.name}</a><span class="player__rank">${rankChip(c.rank ?? 0)}<span class="player__lv">Lv ${c.lv}</span></span></span>
      ${account.user?.id === c.id ? "" : followButton(c.id, { small: true })}
    </li>`,
    )}
  </ol>
</section>`;

// the banner: what the site is, in a glance. Left: the question, what you can do here, the two ways in, and the site in
// numbers (recipes, cooks, ratings, each with its icon; they count up when the page opens). Right: the burger, and
// around it small glass cards of what a recipe here has — five stars filling (rating), servings going up (every amount
// follows), a step timer running (cooking step by step), a heart that keeps getting saved — twinkles, a turning orbit.
const nf = (n) => n.toLocaleString("en").replace(/,/g, "\u202f");
const SPARKLES = [[16, 30, 0], [84, 18, 0.8], [90, 66, 1.6], [10, 74, 1.1]];
// the chip over the question answers it for this hour: the meal it is time for, how many recipes there are for it, and a
// link to them — [from hour, category, icon]
const MEAL_TIMES = [[5, "breakfast", "sun"], [11, "lunch", "utensils"], [16, "dinner", "moon"], [23, "snacks", "moon"]];
const mealNow = (hour = new Date().getHours()) => [...MEAL_TIMES].reverse().find(([from]) => hour >= from) ?? MEAL_TIMES[3];

const hero = (recipes) => {
  const cooks = new Set(recipes.map((r) => r.authorId).filter(Boolean)).size;
  const ratings = recipes.reduce((n, r) => n + (r.ratingCount || 0), 0);
  const stat = (n, key, name, tone) => html`<li><span class="stat-icon" data-tone="${tone}">${icon(name, name === "star")}</span><span class="hero__stat-text"><b data-count="${n}">${nf(n)}</b><span>${t(key)}</span></span></li>`;
  const [, meal, mealIcon] = mealNow();
  const forMeal = recipes.filter((r) => tagsOf(r).includes(meal)).length;
  return html`
<section class="hero" data-theme="light">
  <div class="hero__bg" aria-hidden="true"><i class="hero__blob"></i><i class="hero__blob hero__blob--2"></i></div>
  <div class="hero__copy">
    <a class="chip hero__chip" href="/recipes?cat=${meal}">${icon(mealIcon)}<b>${t(`hero.meal.${meal}`)}</b>${forMeal ? html`<span class="hero__chip-n">${forMeal} ${t("hero.stat.recipes")}</span>` : ""}${icon("arrow")}</a>
    <h1 class="hero__title">${t("hero.title")} <span class="hero__emoji" aria-hidden="true">😋</span></h1>
    <p class="hero__lede">${t("hero.lede")}</p>
    <div class="hero__actions">
      <a class="btn btn--accent btn--lg" href="/recipes">${t("action.browse")}${icon("arrow")}</a>
      <a class="btn btn--soft btn--lg" data-spin href="/recipe/new">${t("action.add")}${icon("plus")}</a>
    </div>
    <ul class="hero__stats">${stat(recipes.length, "hero.stat.recipes", "book", "orange")}${stat(cooks, "hero.stat.cooks", "users", "berry")}${stat(ratings, "hero.stat.ratings", "star", "gold")}</ul>
  </div>
  <div class="stage" aria-hidden="true">
    <i class="stage__orbit"></i>
    ${SPARKLES.map(([x, y, d]) => html`<i class="stage__sparkle" style="--x:${x}%;--y:${y}%;--t:${d}s"></i>`)}
    <div class="stage__fallback"><img src="/assets/burger.webp" width="800" height="800" alt="" fetchpriority="high" decoding="async"></div>
    <canvas></canvas>
    <span class="hero-card hero-card--stars">${[0, 1, 2, 3, 4].map((k) => html`<i style="--k:${k}">${icon("star", true)}</i>`)}<b>5.0</b></span>
    <span class="hero-card hero-card--serve"><i class="hero-card__btn">${icon("minus")}</i>${icon("users")}<b class="hero-card__num"><i>2</i><i>4</i><i>6</i><i>2</i></b><span>${t("unit.people")}</span><i class="hero-card__btn hero-card__btn--plus">${icon("plus")}</i></span>
    <span class="hero-card hero-card--timer"><svg class="hero-card__ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/><circle class="hero-card__run" cx="18" cy="18" r="15"/></svg><b>15</b><span>${t("unit.min")}</span></span>
    <span class="hero-card hero-card--save"><i class="hero-card__heart">${icon("heart", true)}${[0, 60, 120, 180, 240, 300].map((a) => html`<b style="--a:${a}deg"></b>`)}</i><span>${t("action.save")}</span><b class="hero-card__plus">+1</b></span>
  </div>
</section>`;
};

export async function view() {
  const [recipes, cooks] = await Promise.all([getRecipes(), getCooks().catch(() => [])]);
  setPodium(cooks); // the freshest top 3 for every frame on this page
  // the paid row: today's VIP first, then the other paid recipes taking turns (core/promo.js), up to 4
  const featured = paidInTurn(recipes).slice(0, FEATURED_ON_HOME);
  const quick = recipes
    .filter((r) => !featured.includes(r))
    .sort((a, b) => a.minutes - b.minutes || (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 8);

  return {
    title: `${SITE.name} — ${t("site.title")}`,
    description: t("site.description"),
    data: { recipes },
    html: html`
<div class="dash">
  <div class="dash__main">
    ${hero(recipes)}
    ${section({ id: "categories", title: t("section.filters") }, html`${searchBar()}${categoryRow(CATEGORIES)}`)}
    ${featured.length ? section({ id: "featured", title: t("section.featured") }, recipeGrid(featured)) : ""}
    ${quick.length ? section({ id: "popular", title: t("section.quick"), href: "/recipes?cat=t15" }, recipeGrid(quick)) : ""}
  </div>
  <aside class="dash__side" aria-label="${t("feature.aria")}">
    ${suggester(featuredToday(recipes))}
    ${cooks.length ? topCooks(cooks) : ""}
  </aside>
</div>`,
  };
}
