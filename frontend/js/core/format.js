// Numbers on a recipe. Pure functions (no DOM), tested in tests/format.test.js.
const FRACTIONS = [
  [0.25, "¼"],
  [1 / 3, "⅓"],
  [0.5, "½"],
  [2 / 3, "⅔"],
  [0.75, "¾"],
];

// 1.5 → "1½", 0.25 → "¼", 2.4 → "2.4", 333.33 → "333"
export function formatAmount(n) {
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n >= 20) return String(Math.round(n));
  const whole = Math.floor(n);
  const rest = n - whole;
  if (rest < 0.05) return String(whole);
  if (rest > 0.95) return String(whole + 1);
  const frac = FRACTIONS.find(([v]) => Math.abs(rest - v) < 0.04);
  if (frac) return `${whole || ""}${frac[1]}`;
  return String(Math.round(n * 10) / 10);
}

// an ingredient's amount for a different number of servings
export const scaleAmount = (amount, from, to) => (amount == null ? null : (amount * to) / from);

// 95 → { h: 1, m: 35 }
export const splitMinutes = (minutes) => ({ h: Math.floor(minutes / 60), m: minutes % 60 });

// ingredients or steps → the runs of rows under the same subtitle, in order: [{ section: { mn, en } | null, rows }].
// A recipe without subtitles is one run with section null.
export function groupBySection(rows) {
  const groups = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last && (last.section?.mn ?? null) === (row.section?.mn ?? null)) last.rows.push(row);
    else groups.push({ section: row.section ?? null, rows: [row] });
  }
  return groups;
}
