// The site's top 3 cooks (the first three of the home page's "Шилдэгүүд": backend/people.js topCooks, same order) wear
// a podium frame instead of their rank's halo, wherever their photo is drawn (components/rank.js).
//   loadPodium()       fetches the top 3 (again after a minute); the router waits for it before drawing a page
//   setPodium(cooks)   the list the home page already has
//   placeOf(id)        1, 2, 3, or 0 for everyone else
import { getCooks } from "./api.js";

const FRESH = 60_000;
let places = new Map();
let at = 0;
let job = null;

export const placeOf = (id) => (id ? places.get(id) ?? 0 : 0);

export function setPodium(cooks) {
  places = new Map(cooks.slice(0, 3).map((c, i) => [c.id, i + 1]));
  at = Date.now();
}

export function loadPodium() {
  if (Date.now() - at < FRESH) return Promise.resolve();
  job ??= getCooks()
    .then(setPodium)
    .catch(() => {}) // without the list nobody wears the frame; the page still draws
    .finally(() => (job = null));
  return job;
}
