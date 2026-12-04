import { test } from "node:test";
import assert from "node:assert/strict";
import { formatAmount, scaleAmount, splitMinutes } from "../frontend/js/core/format.js";
import { html, raw, esc } from "../frontend/js/core/html.js";

test("amounts read like a cook writes them", () => {
  assert.equal(formatAmount(1.5), "1½");
  assert.equal(formatAmount(0.25), "¼");
  assert.equal(formatAmount(2 / 3), "⅔");
  assert.equal(formatAmount(2.4), "2.4");
  assert.equal(formatAmount(3.98), "4");
  assert.equal(formatAmount(333.33), "333");
  assert.equal(formatAmount(null), "");
});

test("scaling to more or fewer servings", () => {
  assert.equal(scaleAmount(400, 4, 2), 200);
  assert.equal(formatAmount(scaleAmount(1, 4, 6)), "1½");
  assert.equal(scaleAmount(null, 4, 8), null);
  assert.deepEqual(splitMinutes(95), { h: 1, m: 35 });
});

test("html`` escapes values and keeps its own markup", () => {
  const title = `<img src=x onerror="alert(1)">`;
  const out = String(html`<h3 title="${title}">${title}</h3>${[html`<i>${"a&b"}</i>`, raw("<b>ok</b>")]}${null}${false}${0}`);
  assert.equal(out, `<h3 title="${esc(title)}">${esc(title)}</h3><i>a&amp;b</i><b>ok</b>0`);
  assert.equal(out.includes("<img"), false);
});

test("rows are grouped under their subtitles, in order", async () => {
  const { groupBySection } = await import("../frontend/js/core/format.js");
  const S = (mn) => ({ mn, en: mn.toUpperCase() });
  const rows = [{ n: 1 }, { n: 2, section: S("a") }, { n: 3, section: S("a") }, { n: 4, section: S("b") }, { n: 5 }];
  assert.deepEqual(
    groupBySection(rows).map((g) => [g.section?.mn ?? null, g.rows.map((r) => r.n)]),
    [[null, [1]], ["a", [2, 3]], ["b", [4]], [null, [5]]],
  );
  assert.deepEqual(groupBySection([]), []);
});
