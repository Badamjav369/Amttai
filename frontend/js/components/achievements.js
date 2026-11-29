// The achievements a person has earned (core/achievements.js), as a row of round badges: only the picture, no words
// (the name shows when you point at one). A person with none shows nothing. css: .medals, .medal.
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { icon } from "./icons.js";

// view: the row belongs to the profile's "not editing" part (it is hidden while the name is edited)
export const medals = (list, { view = false } = {}) => {
  const earned = list.filter((a) => a.earned);
  return earned.length
    ? html`<ul class="medals"${view ? html` data-view` : ""}>${earned.map((a) => html`<li class="medal tile orb" data-tone="${a.tone}" role="img" aria-label="${t(`ach.${a.id}`)}" title="${t(`ach.${a.id}`)} · ${t(`ach.${a.id}.d`)}">${icon(a.icon)}</li>`)}</ul>`
    : "";
};
