// Page component: home. Markup only; behavior lives in features/home/home.js.
import { SITE } from "../core/site.js";
import { t, tr } from "../core/i18n.js";
import { icon } from "../components/icons.js";
import { art } from "../components/art.js";
import { section } from "../components/section-head.js";
import { searchBar } from "../components/search-bar.js";
import { categoryRow } from "../components/category-card.js";
import { recipeGrid, recipeTiles, recipeCard } from "../components/recipe-card.js";
import { CATEGORIES, POPULAR, NEWEST, featuredToday } from "../data/recipes.js";

export const meta = {
  title: `${SITE.name} — ${t("site.title")}`,
  description: t("site.description"),
};

// small pieces floating around the burger: the clock, and the cheap everyday foods: [art, x, y, size (% of the stage), turn, seconds, delay, in front of the burger?]
const decor = [
  ["stopwatch", 3, 5, 15, -8, 7, 0, false],
  ["carrot", 85, 4, 11, 16, 6, 1.2, false],
  ["egg", 83, 73, 13, 8, 8, 0.6, true],
  ["tomato", -1, 66, 14, -12, 7.5, 2, true],
];

const hero = `
<section class="hero" data-theme="light">
  <div class="hero__bg" aria-hidden="true"></div>
  <div class="hero__copy">
    <p class="chip">${icon("clock")}${t("hero.chip")}</p>
    <h1 class="hero__title">${t("hero.title")} <span class="hero__emoji">🤤</span></h1>
    <p class="hero__lede">${t("hero.lede")}</p>
    <div class="hero__actions">
      <a class="btn btn--accent btn--lg" href="/recipes">${t("action.browse")}${icon("arrow")}</a>
      <a class="btn btn--soft btn--lg" href="/recipe/new">${t("action.add")}${icon("plus")}</a>
    </div>
  </div>
  <div class="stage" aria-hidden="true">
    ${decor.map(([name, x, y, s, r, t, d, front]) => `<span class="stage__decor${front ? " stage__decor--front" : ""}" style="--x:${x}%;--y:${y}%;--s:${s}%;--r:${r}deg;--t:${t}s;--d:${d}s">${art(name)}</span>`).join("")}
    <div class="stage__fallback">${art("burger")}</div>
    <canvas></canvas>
    <p class="chip stage__float stage__float--facts"><span>${icon("clock")}<b>${t("hero.quick")}</b></span><span>${icon("wallet")}<b>${t("hero.budget")}</b></span></p>
    <p class="chip stage__float stage__float--people">
      <span class="avatars">${[...t("hero.avatars")].map((ch, i) => `<i data-tone="${["peach", "sage", "lavender"][i]}">${ch}</i>`).join("")}</span><span><b>128</b> ${t("hero.people")}</span>
    </p>
  </div>
</section>`;

const today = featuredToday();
const featured = recipeCard(today, { eyebrow: icon("sun") + t("feature.chip"), mod: " recipe-card--feature" });

export const main = `
<div class="dash">
  <div class="dash__main">
    ${hero}
    ${section({ id: "categories", title: t("section.filters") }, searchBar() + categoryRow(CATEGORIES))}
    ${section({ id: "popular", title: t("section.quick"), href: "/recipes" }, recipeGrid(POPULAR.filter((r) => r.id !== today.id).slice(0, 8)))}
  </div>
  <aside class="dash__side" aria-label="${t("feature.aria")}">
    ${featured}
    ${section({ id: "new", title: t("section.new"), href: "/recipes?sort=new" }, recipeTiles(NEWEST))}
  </aside>
</div>`;
