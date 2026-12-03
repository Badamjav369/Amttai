// The top of a profile (yours and anyone's), laid out like a social profile: a wide cover (the picture they chose,
// or else their best-rated recipe photo) lit in the colour of their rank; their photo on the cover's edge in their
// rank's setting (components/rank.js); beside it their name, the rank, their level (every achievement level added up),
// a bar to the next rank and how much is left, their counts; the buttons on the right (on your own profile Edit
// opens components/profile-dialog.js). The achievements themselves are shown beside it (profileTop). css: .player.
//   profileHero({ person, recipes, achievements, name, actions, tallies })   name, actions, tallies: markup
//   tally({ icon, tone, n, label, href, attr })   one count: a small toned icon, the number, the word
//   countUp()   the numbers run up from 0 when the page opens (features/profile, features/person)
//   byline(person, achievements, extra)   a person's photo in their rank setting, name, rank and level, small (the recipe page)
import { t } from "../core/i18n.js";
import { html, raw } from "../core/html.js";
import { standing } from "../core/achievements.js";
import { rankFrame, rankChip, rankName } from "./rank.js";
import { icon as drawIcon } from "./icons.js";

// with no cover of their own: their best-rated recipe photo
const autoCover = (recipes) =>
  recipes.filter((r) => r.photo).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0))[0]?.photo ?? "";

// legend: stars that twinkle over the cover
const STARS = [[8, 22], [19, 62], [31, 18], [44, 48], [58, 14], [70, 58], [82, 26], [93, 66]].map(
  ([x, y], i) => html`<i class="player__star" style="--x:${x}%;--y:${y}%;--t:${-i * 0.37}s"></i>`,
);

// their rank, then their level: "[Заан] Lv 18"
const rankLine = (rank, lv) => html`${rankChip(rank)}<span class="player__lv">Lv ${lv}</span>`;

// attr: a data- attribute the page's script uses to change the number (data-followers, data-saved-total)
export const tally = ({ icon, tone, n, label, href, attr }) => {
  const body = html`<span class="tile orb tally__icon" data-tone="${tone}" aria-hidden="true">${drawIcon(icon)}</span><b class="tally__n"${attr ? raw(` ${attr}`) : ""}>${n}</b><span class="tally__label">${label}</span>`;
  return href ? html`<a class="tally" href="${href}">${body}</a>` : html`<span class="tally">${body}</span>`;
};

export function profileHero({ person, recipes, achievements, name, actions, tallies }) {
  const { lv, rank, next, toNext } = standing(achievements);
  const auto = autoCover(recipes);
  const cover = person.cover || auto;
  return html`<section class="panel player" data-tone="lavender" data-rank="${rank}" aria-labelledby="who-title">
  <div class="player__cover" data-cover data-auto="${auto}">${cover ? html`<img class="player__cover-img" data-cover-img src="${cover}" alt="" decoding="async">` : ""}${rank >= 5 ? html`<i class="player__aurora" aria-hidden="true"></i><span aria-hidden="true">${STARS}</span>` : ""}
  </div>
  <div class="player__bar">
    <div class="player__me">
      ${rankFrame(rank, person, { attr: "data-avatar" })}
    </div>
    <div class="player__info">
      ${name}
      <p class="player__rank">${rankLine(rank, lv)}<span class="player__xp" aria-hidden="true"><i style="--p:${Math.round(toNext * 100)}%"></i></span>${next != null ? html`<span class="player__next">${t("rank.next").replace("{rank}", rankName(rank + 1)).replace("{n}", next - lv)}</span>` : ""}</p>
    </div>
    ${actions}
    <p class="tallies player__tallies">${tallies}</p>
  </div>
</section>`;
}

// a person as the author of something: photo in their frame, name (a link to their page), title and level, then
// extra (the date); with no account (the site's own recipes) just the name
export function byline(person, achievements, extra = "") {
  const { lv, rank } = standing(achievements);
  const face = rankFrame(rank, person);
  const name = person.id ? html`<a class="byline__name" href="/people/${person.id}">${person.name}</a>` : html`<b class="byline__name">${person.name}</b>`;
  return html`<div class="byline" data-tone="lavender" data-rank="${rank}">
  ${person.id ? html`<a class="byline__face" href="/people/${person.id}" tabindex="-1" aria-hidden="true">${face}</a>` : html`<span class="byline__face">${face}</span>`}
  <div class="byline__text">${name}${person.id ? html`<p class="player__rank">${rankLine(rank, lv)}</p>` : ""}${extra ? html`<span class="byline__extra">${extra}</span>` : ""}</div>
</div>`;
}

export function countUp() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const el of document.querySelectorAll(".player .tally__n")) {
    const to = Number(el.textContent);
    if (!(to > 1)) continue;
    const start = performance.now();
    let shown = (el.textContent = "0");
    const step = (now) => {
      if (!el.isConnected || el.textContent !== shown) return; // something else wrote it (a follow, a save): leave it
      const k = Math.min(1, (now - start) / 900);
      el.textContent = shown = String(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}

// the top row of a profile page: the card, and the achievements beside it on the right (below it on narrow screens)
export const profileTop = (player, achievements) =>
  html`<div class="profile-top">${player}${achievements ? html`<div class="panel ach-panel">${achievements}</div>` : ""}</div>`;
