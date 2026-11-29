// Page: home. Loads the recipes, returns the markup; behavior lives in features/home/home.js.
// What it shows (and only this): the banner, the categories (they open the Recipes page), the top-right card (the paid "VIP" recipe),
// featured (paid, up to 4), quick meals (8) and new (4). A recipe is never shown twice on this page.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { getRecipes } from "../core/api.js";
import { spotlightToday, promotedFirst, FEATURED_ON_HOME } from "../core/promo.js";
import { icon } from "../components/icons.js";
import { art } from "../components/art.js";
import { section } from "../components/section-head.js";
import { searchBar } from "../components/search-bar.js";
import { categoryRow } from "../components/category-card.js";
import { recipeGrid, recipeTiles, recipeCard } from "../components/recipe-card.js";
import { CATEGORIES } from "../data/categories.js";

// The top-right card: the paid "VIP" recipe; with none paid, one of the 5 best-rated recipes with a photo (changes daily).
export function featuredToday(pool, now = new Date()) {
  const top = pool
    .filter((r) => r.photo && r.rating != null)
    .sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id))
    .slice(0, 5);
  if (!top.length) return null;
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
  return top[day % top.length];
}

// small pieces floating around the burger: [art, x, y, size (% of the stage), turn, seconds, delay, in front?]
const DECOR = [
  ["stopwatch", 3, 5, 15, -8, 7, 0, false],
  ["carrot", 85, 4, 11, 16, 6, 1.2, false],
  ["egg", 83, 73, 13, 8, 8, 0.6, true],
  ["tomato", -1, 66, 14, -12, 7.5, 2, true],
];

const hero = (recipes) => html`
<section class="hero" data-theme="light">
  <div class="hero__bg" aria-hidden="true"></div>
  <div class="hero__copy">
    <p class="chip">${icon("clock")}${t("hero.chip")}</p>
    <h1 class="hero__title">${t("hero.title")} <span class="hero__emoji" aria-hidden="true">🤤</span></h1>
    <p class="hero__lede">${t("hero.lede")}</p>
    <div class="hero__actions">
      <a class="btn btn--accent btn--lg" href="/recipes">${t("action.browse")}${icon("arrow")}</a>
      <a class="btn btn--soft btn--lg" data-spin href="/recipe/new">${t("action.add")}${icon("plus")}</a>
    </div>
  </div>
  <div class="stage" aria-hidden="true">
    ${DECOR.map(([name, x, y, s, r, sec, d, front]) => html`<span class="stage__decor${front ? " stage__decor--front" : ""}" style="--x:${x}%;--y:${y}%;--s:${s}%;--r:${r}deg;--t:${sec}s;--d:${d}s">${art(name)}</span>`)}
    <div class="stage__fallback"><img src="/assets/burger.webp" width="800" height="800" alt="" fetchpriority="high" decoding="async"></div>
    <canvas></canvas>
    <p class="chip stage__float stage__float--facts"><span>${icon("clock")}<b>${t("hero.quick")}</b></span><span>${icon("leaf")}<b>${t("hero.few")}</b></span></p>
    ${recipes.length
      ? html`<p class="chip stage__float stage__float--people">
          <span class="avatars">${recipes.filter((r) => r.photo).slice(0, 3).map((r) => html`<i data-tone="${r.tone}"><img src="${r.photo}" alt="" width="28" height="28" loading="lazy"></i>`)}</span>
          <span><b>${recipes.length}</b> ${t("hero.count")}</span>
        </p>`
      : ""}
  </div>
</section>`;

export async function view() {
  const recipes = await getRecipes();
  const spot = spotlightToday(recipes);
  const others = recipes.filter((r) => r !== spot);
  const newest = others.filter((r) => !r.promo).slice(0, 4); // a paid recipe is never hidden among the small tiles
  const rest = others.filter((r) => !newest.includes(r));
  const today = spot ?? featuredToday(rest);
  // Онцлох: up to 4 paid recipes (they take turns every hour when more are paid); quick meals: the others, quickest first
  const featured = promotedFirst(rest.filter((r) => r.promo && r !== today)).slice(0, FEATURED_ON_HOME).filter((r) => r.promo);
  const quick = rest
    .filter((r) => r !== today && !featured.includes(r))
    .sort((a, b) => a.minutes - b.minutes || (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, 8);

  return {
    title: `${SITE.name} — ${t("site.title")}`,
    description: t("site.description"),
    html: html`
<div class="dash">
  <div class="dash__main">
    ${hero(recipes)}
    ${section({ id: "categories", title: t("section.filters") }, html`${searchBar()}${categoryRow(CATEGORIES)}`)}
    ${featured.length ? section({ id: "featured", title: t("section.featured") }, recipeGrid(featured)) : ""}
    ${quick.length ? section({ id: "popular", title: t("section.quick"), href: "/recipes?cat=t15" }, recipeGrid(quick)) : ""}
  </div>
  <aside class="dash__side" aria-label="${t("feature.aria")}">
    ${today ? recipeCard(today, { mod: " recipe-card--feature", lazy: false }) : ""}
    ${newest.length ? section({ id: "new", title: t("section.new"), href: "/recipes" }, recipeTiles(newest)) : ""}
  </aside>
</div>`,
  };
}
