// Language: Mongolian or English. Saved in the browser; the first visit follows the browser's language.
// t("key") gives a word from data/messages.js; tr({ mn, en }) picks one from a pair (recipe names).
import { MESSAGES } from "../data/messages.js";

const saved = (() => {
  try {
    return localStorage.getItem("lang");
  } catch {
    return null;
  }
})();

export const lang = MESSAGES[saved] ? saved : navigator.language?.toLowerCase().startsWith("mn") ? "mn" : "en";
export const otherLang = lang === "mn" ? "en" : "mn";
document.documentElement.lang = lang;

export const t = (key) => MESSAGES[lang][key] ?? MESSAGES.en[key] ?? key;
export const tr = (pair) => pair[lang] ?? pair.en;

export function setLang(next) {
  try {
    localStorage.setItem("lang", next);
  } catch {}
  location.reload();
}
