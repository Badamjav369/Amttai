import { test } from "node:test";
import assert from "node:assert/strict";
import { readQuery, toQuery, filterRecipes } from "../frontend/js/core/filter.js";

const R = (id, minutes, rating, cats, createdAt, keywords = "") => ({ id, title: { mn: id, en: id.toUpperCase() }, minutes, rating, cats, cost: "cheap", createdAt, keywords });
const list = [R("soup", 25, 4.6, ["soup"], "2026-01-03", "лууван · carrot"), R("cake", 5, null, ["dessert"], "2026-01-04"), R("buuz", 30, 4.9, ["steamed"], "2026-01-01")];

test("the address is read safely", () => {
  assert.deepEqual(readQuery("?q=egg&cat=soup&sort=quick", ["all", "soup"]), { q: "egg", cat: "soup", sort: "quick" });
  assert.deepEqual(readQuery("?cat=<x>&sort=constructor", ["all"]), { q: "", cat: "all", sort: "new" });
  assert.equal(toQuery({ q: " egg ", cat: "all", sort: "new" }), "?q=egg");
  assert.equal(toQuery({ q: "", cat: "all", sort: "new" }), "");
});

test("filters by category, derived tags and ingredient words; sorts", () => {
  const ids = (s) => filterRecipes(list, { q: "", cat: "all", sort: "new", ...s }).map((r) => r.id);
  assert.deepEqual(ids({}), ["cake", "soup", "buuz"]);
  assert.deepEqual(ids({ sort: "quick" }), ["cake", "soup", "buuz"]);
  assert.deepEqual(ids({ sort: "rating" }), ["buuz", "soup", "cake"], "unrated last");
  assert.deepEqual(ids({ cat: "t15" }), ["cake"]);
  assert.deepEqual(ids({ q: "CARROT" }), ["soup"]);
  assert.deepEqual(ids({ q: "лууван soup" }), ["soup"]);
  assert.deepEqual(ids({ q: "лууван cake" }), []);
});
