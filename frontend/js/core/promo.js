// Paid places (backend: recipes.promo is "spotlight" or "vip" while the paid time runs; migrations 0008, 0009).
//   spotlight  "VIP" (the dearest): the first of the home page's paid row, and the very first place of the Recipes page
//              in every search and category (the highest rank)
//   vip        "Онцлох": right after the VIPs, all of them, in every search and category the recipe matches
// So a list starts with its paid recipes (VIP, then Онцлох), then the others. Their number is capped (SPOTLIGHT_SLOTS,
// FEATURED_SLOTS) so they never fill the page, one person can hold only a few, and only a well-rated recipe with a photo
// can have one (so a paid place also means a good recipe).
// The price and the days live here, once: the server charges these, the pages show these.
// Pure functions, tested in tests/promo.test.js.

export const PLANS = {
  vip: { days: 7, price: 15000 },
  spotlight: { days: 3, price: 40000 },
};
// Limits, so paid places never crowd out the recipes people came for:
export const SPOTLIGHT_SLOTS = 3; // at most this many recipes can be "VIP" at the same time
export const FEATURED_SLOTS = 8; // at most this many recipes can be "Онцлох" at the same time
export const PER_PERSON = { spotlight: 1, vip: 2 }; // running places one person can hold at once
export const QUALITY = { ratings: 3, rating: 4 }; // a place is only for a recipe with a photo, rated by 3+, 4.0+ on average
export const FEATURED_ON_HOME = 4; // how many paid recipes the home page shows (VIP first)
export const money = (n) => `${n.toLocaleString("en-US")}₮`;

// why a recipe cannot have a paid place yet ("photo", "ratings", "rating"), or null when it can
export function notReady(r) {
  if (!r.photo) return "photo";
  if ((r.ratingCount ?? 0) < QUALITY.ratings) return "ratings";
  if ((r.rating ?? 0) < QUALITY.rating) return "rating";
  return null;
}

// the spotlight recipe for today (several take turns by day), or null
export function spotlightToday(list, now = new Date()) {
  const paid = list.filter((r) => r.promo === "spotlight").sort((a, b) => a.id.localeCompare(b.id));
  return paid.length ? paid[Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000) % paid.length] : null;
}

// the paid recipes of `list` in the order they get their places: today's VIP (from `all`, whatever was searched), the
// other VIPs, then the Онцлох ones. Inside each group they take turns every hour, so the first places are shared fairly.
export function paidInTurn(list, now = new Date(), all = list) {
  const lead = spotlightToday(all, now);
  const paid = list.filter((r) => r.promo && r !== lead).sort((a, b) => a.id.localeCompare(b.id));
  const hour = Math.floor(now.getTime() / 3600e3);
  const group = (kind) => {
    const g = paid.filter((r) => r.promo === kind);
    const start = g.length ? hour % g.length : 0;
    return [...g.slice(start), ...g.slice(0, start)];
  };
  return [...(lead ? [lead] : []), ...group("spotlight"), ...group("vip")];
}

// `list` is what matches the search and category, `all` is every recipe: the paid ones first (VIP, then every Онцлох),
// then the others in their own order.
export function promotedFirst(list, now = new Date(), all = list) {
  const paid = paidInTurn(list, now, all);
  return paid.length ? [...paid, ...list.filter((r) => !paid.includes(r))] : list;
}
