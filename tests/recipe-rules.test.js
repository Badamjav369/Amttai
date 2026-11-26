import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecipe, checkPhoto, LIMITS } from "../frontend/js/core/recipe-rules.js";

const good = () => ({
  title: "  Хонины   шөл ",
  minutes: "40",
  servings: 4,
  kcal: "",
  cost: "cheap",
  cats: ["soup", "dinner", "soup"],
  ingredients: [{ amount: "1,5", unit: "kg", name: "Хонины мах" }, { amount: "", unit: "", name: "" }, { amount: "", unit: "bogus", name: "Давс" }],
  steps: ["Махаа буцалгана.", "   ", "Ногоогоо хийнэ."],
});

test("a good recipe is cleaned up", () => {
  const r = validateRecipe(good());
  assert.equal(r.ok, true);
  assert.equal(r.value.title, "Хонины шөл");
  assert.equal(r.value.minutes, 40);
  assert.equal(r.value.kcal, null);
  assert.deepEqual(r.value.cats, ["soup", "dinner"]);
  assert.deepEqual(r.value.ingredients, [
    { amount: 1.5, unit: "kg", name: "Хонины мах" },
    { amount: null, unit: "", name: "Давс" },
  ]);
  assert.deepEqual(r.value.steps, ["Махаа буцалгана.", "Ногоогоо хийнэ."]);
});

test("every broken field gets its own code", () => {
  const r = validateRecipe({ title: "ab", minutes: "0", servings: "2.5", cost: "free", cats: ["all"], ingredients: [{ amount: "-1", name: "x" }], steps: ["ok"] });
  assert.equal(r.ok, false);
  assert.deepEqual(r.errors, { title: "too_short", minutes: "range", servings: "invalid", cost: "invalid", cats: "invalid", "ingredients.0": "invalid", "steps.0": "too_short" });
});

test("missing lists and too many categories", () => {
  const r = validateRecipe({ ...good(), cats: ["soup", "dinner", "lunch", "fried", "boiled", "baked"], ingredients: [], steps: [] });
  assert.equal(r.errors.cats, "too_many");
  assert.equal(r.errors.ingredients, "required");
  assert.equal(r.errors.steps, "required");
});

test("photo checks", () => {
  assert.equal(checkPhoto(null), null);
  assert.equal(checkPhoto({ size: 10, type: "image/gif" }), "photo_type");
  assert.equal(checkPhoto({ size: LIMITS.photoBytes + 1, type: "image/png" }), "photo_size");
  assert.equal(checkPhoto({ size: 10, type: "image/webp" }), null);
});
