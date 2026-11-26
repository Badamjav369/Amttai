import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify, newRecipeId } from "../backend/slug.js";

test("Mongolian titles become Latin ids", () => {
  assert.equal(slugify("Хонины шөл"), "khoniny-shul");
  assert.equal(slugify("Өндөгтэй рамен!"), "undugtei-ramen");
  assert.equal(slugify("Quick  Cheeseburger"), "quick-cheeseburger");
  assert.equal(slugify("🍜🍜"), "");
});

test("ids get a random tail and a fallback name", () => {
  assert.equal(newRecipeId("Бууз", new Uint8Array([0, 1, 2, 3])), "buuz-abcd");
  assert.match(newRecipeId("🍜"), /^recipe-[a-z2-9]{4}$/);
});
