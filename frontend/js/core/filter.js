// The Recipes page's search, category and order, as pure functions over the recipe list (tests/filter.test.js).
// The address holds the state (?q=…&cat=…&sort=…) so a filtered page can be shared or reloaded.
import { tagsOf } from "../data/categories.js";
import { promotedFirst } from "./promo.js";

export const SORTS = {
  new: (a, b) => b.createdAt.localeCompare(a.createdAt),
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.createdAt.localeCompare(a.createdAt),
};

export function readQuery(search, catIds) {
  const p = new URLSearchParams(search);
  return {
    q: (p.get("q") || "").slice(0, 80),
    cat: catIds.includes(p.get("cat")) ? p.get("cat") : "all",
    sort: Object.hasOwn(SORTS, p.get("sort")) ? p.get("sort") : "new",
  };
}

export function toQuery({ q, cat, sort }) {
  const p = new URLSearchParams();
  if (q.trim()) p.set("q", q.trim());
  if (cat !== "all") p.set("cat", cat);
  if (sort !== "new") p.set("sort", sort);
  return p.size ? `?${p}` : "";
}

// every word typed must appear in the title (either language) or an ingredient
export function matches(r, { q, cat }) {
  if (cat !== "all" && !tagsOf(r).includes(cat)) return false;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = `${r.title.mn} ${r.title.en} ${r.keywords ?? ""}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

export const filterRecipes = (list, state, now = new Date()) => promotedFirst(list.filter((r) => matches(r, state)).sort(SORTS[state.sort]), now, list);
