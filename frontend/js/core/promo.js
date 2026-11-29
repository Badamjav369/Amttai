// Paid places (backend: recipes.promo is "spotlight" or "vip" while the paid time runs; migrations 0008, 0009).
//   spotlight  "VIP" (the dearest): the card at the top right of the home page, and the very first place of the Recipes page
//              in every search and category (the highest rank)
//   vip        "Онцлох": right after the VIPs on the Recipes page (all of them), in every search and category the recipe matches
// The price and the days live here, once: the server charges these, the pages show these.
// Pure functions, tested in tests/promo.test.js.

export const PLANS = {
  vip: { days: 7, price: 15000 },
  spotlight: { days: 3, price: 40000 },
};
export const SPOTLIGHT_SLOTS = 3; // at most this many recipes can be "VIP" at the same time
export const FEATURED_ON_HOME = 4; // how many Онцлох recipes the home page shows
export const money = (n) => `${n.toLocaleString("en-US")}₮`;

// the spotlight recipe for today (several take turns by day), or null
export function spotlightToday(list, now = new Date()) {
  const paid = list.filter((r) => r.promo === "spotlight").sort((a, b) => a.id.localeCompare(b.id));
  return paid.length ? paid[Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000) % paid.length] : null;
}

// `list` is what matches the search and category, `all` is every recipe. The list reads top down:
// today's VIP (whatever was searched), the other VIP recipes, then all the Онцлох ones that match, then the rest.
// Inside each group the paid recipes take turns every hour, so the first places are shared fairly.
export function promotedFirst(list, now = new Date(), all = list) {
  const lead = spotlightToday(all, now);
  const paid = list.filter((r) => r.promo && r !== lead).sort((a, b) => a.id.localeCompare(b.id));
  if (!lead && !paid.length) return list;
  const hour = Math.floor(now.getTime() / 3600e3);
  const group = (kind) => {
    const g = paid.filter((r) => r.promo === kind);
    const start = g.length ? hour % g.length : 0;
    return [...g.slice(start), ...g.slice(0, start)];
  };
  const first = [...(lead ? [lead] : []), ...group("spotlight"), ...group("vip")];
  return [...first, ...list.filter((r) => !first.includes(r))];
}
