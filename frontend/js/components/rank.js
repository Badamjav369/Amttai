// Rank (цол): one title for the whole person (core/achievements.js standing → rank 0–5), named after the fruits said
// to taste best: Үр (a seed, no rank yet) → Гүзээлзгэнэ → Интоор → Усан үзэм → Манго → Хан боргоцой. Drawn as light,
// apart from the metal achievement medals: the person's photo in a ring of flowing colour (the fruit's) that glows, and
// every rank adds more life — a light running round the ring, a comet circling it (Интоор), a second orbit of beads and
// twinkles (Усан үзэм), a ring of fire with embers rising and two comets (Манго). Хан боргоцой is its own world, not a
// bigger copy of the others or of the legend badge: a night sky — a dark nebula of magenta and cyan full of stars
// behind the photo, an electric cyan-violet-magenta ring, a tilted planet ring with a moon going round (behind the photo,
// then in front of it), stardust rising, three comets, ripples going out — and it alone wears a crown: a slim modern
// tiara in gold that stands out against the night, a rainbow drop at its heart, diamonds, glints.
// Every place draws the same rank, whole: the profile, a card's corner, the author on a recipe, a list. css: .halo, .rank-chip.
// The site's top 3 cooks (core/podium.js) wear a champion's seal in its place, above every rank: a big starburst seal of
// their place's metal (gold, silver, bronze; 24 points for the first, 16 for the second, 12 for the third) turning
// behind them with a holographic shimmer running over it, a thick beveled metal ring with a light chasing round, a
// hexagon crest on top with the place's number, shock waves going out, glitter twinkling round. css: .podium.
//   rankFrame(rank, person, { attr })   the person's photo (or first letter) in their halo; attr: e.g. "data-avatar"
//   rankBadge(rank, person)              the same frame, small, with the name in its title (the corner of a recipe card)
//   rankChip(rank)                       the title as a small glowing pill, a star at its start (Хан боргоцой: a tiara);
//                                        pointing at it (or focusing it) opens a small card of every rank, each drawn
//                                        whole with its effects, the Lv it needs, the one you have marked (.rank-tip)
//   rankName(rank)
import { t } from "../core/i18n.js";
import { html, raw } from "../core/html.js";
import { avatarContent } from "./avatar.js";
import { placeOf } from "../core/podium.js";
import { RANK_LV } from "../core/achievements.js";

export const rankName = (rank) => t(`rank.${rank}`);

const COMETS = [0, 0, 1, 1, 2, 3];
const SPARKS = [[-34, 0.64, 0], [42, 0.68, 0.8], [138, 0.62, 1.5], [214, 0.66, 0.4], [292, 0.63, 1.9], [96, 0.7, 1.2]];
const SPARK_COUNT = [0, 0, 0, 3, 4, 6];
const EMBERS = [[16, 0], [30, 1.1], [46, 0.5], [62, 1.6], [78, 0.8], [24, 2], [56, 2.4], [70, 1.9]];
const EMBER_COUNT = [0, 0, 0, 0, 5, 8];

// Хан боргоцой's planet ring, in two halves: the far one behind the photo, the near one in front, a moon going round in both
const planetRing = (side) => `<i class="halo__planet halo__planet--${side}"><b></b></i>`;

// everything around the ring, more with every rank
const around = (rank) => {
  const parts = [`<i class="halo__glow"></i>`];
  if (rank >= 5) parts.push(`<i class="halo__nebula"></i>`);
  if (rank >= 5) parts.push(`<i class="halo__ripple"></i><i class="halo__ripple halo__ripple--2"></i>`, planetRing("far"));
  if (rank === 4) parts.push(`<i class="halo__flame"></i><i class="halo__flame halo__flame--2"></i>`);
  if (rank >= 3) parts.push(`<i class="halo__orbit"></i>`);
  parts.push(...EMBERS.slice(0, EMBER_COUNT[rank]).map(([x, d]) => `<i class="halo__ember" style="--x:${x}%;--t:${d}s"></i>`));
  parts.push(`<i class="halo__ring"></i>`);
  return raw(parts.join(""));
};
// Хан боргоцой's tiara: the metal (a mask), the rainbow drop, small diamonds [left %, top %] on its points and band,
// and glints that come and go on the points
const TIARA_STONES = [[50, 7], [31, 37.5], [69, 37.5], [15, 64], [85, 64], [22, 80.5], [36, 76.4], [64, 76.4], [78, 80.5]];
const TIARA_GLINTS = [[50, 2, 0], [31, 32, 0.9], [69, 32, 1.6]];
const tiara = () =>
  `<i class="halo__crown"><b class="halo__metal"></b><b class="halo__drop"></b>${TIARA_STONES.map(([x, y]) => `<b class="halo__pearl" style="--x:${x}%;--y:${y}%"></b>`).join("")}${TIARA_GLINTS.map(([x, y, t]) => `<b class="halo__twinkle" style="--x:${x}%;--y:${y}%;--t:${t}s"></b>`).join("")}</i>`;

const over = (rank) => {
  const parts = Array.from({ length: COMETS[rank] }, (_, i) => `<i class="halo__comet" style="--t:${(-i * 2.8) / COMETS[rank]}s"></i>`);
  parts.push(...SPARKS.slice(0, SPARK_COUNT[rank]).map(([a, r, d]) => `<i class="halo__spark" style="--a:${a}deg;--r:${r};--t:${d}s"></i>`));
  if (rank >= 5) parts.push(planetRing("near"));
  if (rank >= 5) parts.push(tiara());
  return raw(parts.join(""));
};

const face = (person, attr) => html`<span class="halo__face"${attr ? raw(` ${attr}`) : ""}>${avatarContent(person)}</span>`;
const frame = (cls, title, rank, person, attr = "") => html`<span class="${cls}" data-rank="${rank}" title="${title}">${around(rank)}${face(person, attr)}${over(rank)}</span>`;

// the champion's seal: the starburst (points by place) as a clip-path, glow and waves behind, the ring, the photo,
// glitter, the crest with the number
const burst = (n, inner) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * 2 * Math.PI - Math.PI / 2;
    const r = (i % 2 ? inner : 1) * 50;
    return `${(50 + r * Math.cos(a)).toFixed(2)}% ${(50 + r * Math.sin(a)).toFixed(2)}%`;
  }).join(",");
const SEAL = { 1: burst(24, 0.84), 2: burst(16, 0.82), 3: burst(12, 0.8) };
const GLITTER = [[-30, 0.86, 0], [25, 0.9, 0.5], [70, 0.84, 1.1], [115, 0.92, 1.7], [160, 0.86, 0.3], [205, 0.9, 0.9], [250, 0.84, 1.5], [300, 0.92, 2]];
const podium = (cls, title, place, person, attr = "") => html`<span class="${cls} podium" data-place="${place}" title="${title}">${raw(
  `<i class="podium__glow"></i><i class="podium__wave"></i><i class="podium__wave podium__wave--2"></i>` +
    `<i class="podium__seal" style="clip-path:polygon(${SEAL[place]})"></i><i class="podium__seal podium__seal--back" style="clip-path:polygon(${SEAL[place]})"></i>` +
    `<i class="podium__ring"></i>`,
)}${face(person, attr)}${raw(
  GLITTER.map(([a, r, t]) => `<i class="halo__spark" style="--a:${a}deg;--r:${r};--t:${t}s"></i>`).join("") +
    `<i class="podium__crest"><b><span>${place}</span></b></i>`,
)}</span>`;
const placeName = (place) => t("rank.place").replace("{n}", place);

export const rankFrame = (rank, person, { attr = "" } = {}) => {
  const place = placeOf(person.id);
  return place ? podium("halo", `${placeName(place)} · ${rankName(rank)}`, place, person, attr) : frame("halo", rankName(rank), rank, person, attr);
};

export const rankBadge = (rank, person) => {
  const place = placeOf(person.id);
  return place ? podium("halo halo--badge", `${person.name} · ${placeName(place)}`, place, person) : frame("halo halo--badge", `${person.name} · ${rankName(rank)}`, rank, person);
};

const chip = (rank, more = "") => html`<span class="rank-chip" data-rank="${rank}"${raw(more)}>${rank ? raw(`<i class="rank-chip__icon"></i>`) : ""}<span>${rankName(rank)}</span></span>`;
export const rankChip = (rank) => chip(rank, ` data-tip tabindex="0"`);

// the card of every rank: from Үр to Хан боргоцой, each in its own halo, the Lv it starts at, yours marked
const FROM_LV = [0, ...RANK_LV];
const rankTip = (current) => html`
<p class="medal-tip__head"><b>${t("rank.tip.title")}</b></p>
<p class="medal-tip__about">${t("rank.tip.about")}</p>
<ul class="rank-tip__rows">${FROM_LV.map(
  (lv, k) => html`<li data-rank="${k}"${k === current ? raw(" data-current") : ""}>${frame("halo halo--tip", rankName(k), k, { name: rankName(k) })}${chip(k)}<b>Lv ${lv}+</b>${k === current ? html`<em>${t("rank.tip.now")}</em>` : html`<em></em>`}</li>`,
)}</ul>`;

// one card for the whole page, put next to the chip that is pointed at or focused, closed when it is left
if (typeof document !== "undefined") {
  let card = null;
  let owner = null;
  const close = () => {
    card?.classList.remove("is-open");
    owner?.removeAttribute("aria-describedby");
    owner = null;
  };
  const open = (target) => {
    if (owner === target) return;
    if (!card) {
      card = Object.assign(document.createElement("div"), { id: "rank-tip", className: "medal-tip rank-tip" });
      card.setAttribute("role", "tooltip");
    }
    card.innerHTML = rankTip(Number(target.dataset.rank));
    document.body.append(card);
    owner = target;
    target.setAttribute("aria-describedby", "rank-tip");
    const r = target.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = card;
    const below = r.bottom + 10 + h <= innerHeight - 8;
    card.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    card.style.top = `${below ? r.bottom + 10 : Math.max(8, r.top - h - 10)}px`;
    requestAnimationFrame(() => card.classList.add("is-open"));
  };
  const chipAt = (el) => el?.closest?.(".rank-chip[data-tip]");
  document.addEventListener("pointerover", (e) => {
    const target = chipAt(e.target);
    if (target) open(target);
    else if (owner && !e.target.closest?.(".rank-tip")) close();
  });
  document.addEventListener("focusin", (e) => (chipAt(e.target) ? open(chipAt(e.target)) : close()));
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
  addEventListener("scroll", close, { passive: true });
}
