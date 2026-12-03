// The achievements a person has (core/achievements.js), as a section of round badges: the picture, its name and five
// dots for the level (pointing at one opens a small window with every level and what it takes). The badge gets richer with
// every level (see medal below). On your own profile the ones not started sit there dimmed, so there
// is something to collect; on someone else's only the ones they have show.
// css: .medals, .medal-item, .award, .medal, .pips, .medal-tip.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { TIERS } from "../core/achievements.js";
import { emblem } from "./emblems.js";
import { LAUREL, WINGS, BIG_WINGS, GEM, STARS } from "./award-parts.js";
import { section } from "./section-head.js";

export const tierName = (a) => t(`tier.${TIERS[a.level - 1]}`);
export const goal = (a, n) => t(`ach.${a.id}.d`).replace("{n}", n);
const label = (a) => (a.level ? `${t(`ach.${a.id}`)} · ${tierName(a)}` : t(`ach.${a.id}`));

// one badge: the round disc (.medal) in a box (.award, the same height at every level), with more around it at every level
// (silver a ring, gold a laurel, diamond wings, a turning ring and a gem, legend all of that bigger plus a glow, rays,
// three gold stars and sparks going round). A crown belongs to the rank (components/rank.js), never to a badge. Also used big, in the "new achievement" window (components/achievement-win.js).
// A person's photo is framed by their rank instead (components/rank.js), never by a badge.
const fx = (name) => html`<i class="award__fx award__${name}"></i>`;
const behind = (level) => [level >= 5 && [fx("aura"), fx("rays")], (level === 2 || level === 4) && fx("ring"), level === 4 && WINGS, level >= 5 && [BIG_WINGS, fx("halo")], level === 3 && LAUREL];
const above = (level) => [level === 4 && GEM, level >= 5 && [STARS, html`<i class="award__fx award__orbit"><b></b><b></b><b></b></i>`]];
const sparks = (level) => Array.from({ length: level >= 3 ? level - 1 : 0 }, () => html`<i class="medal__spark"></i>`);
// the frame alone, around anything: level 0 is a plain disc; locked greys it; with no label it is hidden from screen readers
export const award = ({ level, tone, label, locked = false }, inner) => html`<span class="award"${tone ? html` data-tone="${tone}"` : ""} data-level="${level}"${label ? html` role="img" aria-label="${label}"` : html` aria-hidden="true"`}>${behind(level)}<span class="medal tile orb${locked ? " is-locked" : ""}">${inner}${sparks(level)}</span>${above(level)}</span>`;
export const medal = (a) => award({ level: a.level, tone: a.tone, label: label(a), locked: !a.level }, emblem(a.id));

// the small window that opens when you point at a badge: what it is, every level and what it takes, where you stand
const tip = (a, own) => html`<div class="medal-tip" role="tooltip">
  <p class="medal-tip__head"><b>${t(`ach.${a.id}`)}</b>${a.level ? html`<span class="tier-chip" data-level="${a.level}">${tierName(a)}</span>` : ""}</p>
  <p class="medal-tip__about">${t(`ach.${a.id}.about`)}</p>
  <ul class="medal-tip__rows">${a.steps.map((step, k) => html`<li data-level="${k + 1}"${a.level > k ? html` data-done` : a.level === k ? html` data-next` : ""}><i></i><span>${t(`tier.${TIERS[k]}`)}</span><b>${step} ${t(`ach.${a.id}.u`)}</b>${own && a.level === k ? html`<em>${a.n}/${step}</em>` : ""}</li>`)}</ul>
</div>`;

const pips = (a) => html`<span class="pips" aria-hidden="true">${TIERS.map((_, k) => html`<i${k < a.level ? html` data-on` : ""}></i>`)}</span>`;

// all: show the ones not started too (your own profile)
export const achievementsSection = (list, { all = false } = {}) => {
  const shown = all ? list : list.filter((a) => a.earned);
  if (!shown.length) return "";
  const levels = list.filter((a) => a.earned).map((a) => `${a.id}:${a.level}`).join(" ");
  return section({ id: "achievements", title: t("ach.title") }, html`<ul class="medals" data-levels="${levels}">${shown.map((a, i) => html`<li class="medal-item" data-level="${a.level}" tabindex="0" style="--i:${i}">${medal(a)}<span class="medal-item__name">${t(`ach.${a.id}`)}</span>${pips(a)}${tip(a, all)}</li>`)}</ul>`);
};
