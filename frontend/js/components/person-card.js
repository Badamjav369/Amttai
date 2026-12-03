// One person you follow: a strip of their newest dishes (or their cover), their photo in their rank setting,
// name, rank and level, how many recipes and followers, and Follow (to stop following right here). The whole card
// opens their page.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { rankFrame, rankChip } from "./rank.js";
import { followButton } from "./follow-button.js";

const strip = (p) =>
  p.dishes?.length
    ? p.dishes.map((d) => html`<img src="${d.photo}" alt="" loading="lazy" decoding="async">`)
    : p.cover
      ? html`<img src="${p.cover}" alt="" loading="lazy" decoding="async">`
      : "";

// "{n} жор" with the number in bold
const count = (text, n) => {
  const [before, after = ""] = text.split("{n}");
  return html`${before}<b>${n}</b>${after}`;
};

export const personCard = (p) => {
  const rank = p.rank ?? 0;
  return html`
<article class="panel friend lift" data-rank="${rank}">
  <div class="friend__strip" data-n="${p.dishes?.length || (p.cover ? 1 : 0)}" aria-hidden="true">${strip(p)}</div>
  <div class="friend__body">
    <span class="friend__face">${rankFrame(rank, p)}</span>
    <div class="friend__text">
      <a class="friend__name" href="/people/${p.id}">${p.name}</a>
      <p class="player__rank">${rankChip(rank)}<span class="player__lv">Lv ${p.lv ?? 0}</span></p>
    </div>
    ${followButton(p.id, { small: true })}
  </div>
  <p class="friend__stats"><span>${count(t(p.recipeCount === 1 ? "recipes.count.one" : "recipes.count"), p.recipeCount ?? 0)}</span><span>${count(`{n} ${t("person.followers").toLowerCase()}`, p.followerCount ?? 0)}</span></p>
</article>`;
};
