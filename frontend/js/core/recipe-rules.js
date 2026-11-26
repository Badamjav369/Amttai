// What a valid recipe is. One module for both sides: the add-recipe form checks with it before sending, and the
// backend checks again with the same rules (the server never trusts the browser). Pure: no DOM, no fetch.
// validateRecipe(input) → { ok: true, value } | { ok: false, errors: { field: code } }
// codes: required · too_short · too_long · range · invalid · too_many
import { RECIPE_CATEGORIES } from "../data/categories.js";

export const UNITS = ["", "g", "kg", "ml", "l", "pcs", "tbsp", "tsp", "cup", "pinch", "slice", "clove"];
export const COSTS = ["cheap", "mid"];
export const LIMITS = {
  title: [3, 80],
  author: [0, 40],
  minutes: [1, 600],
  kcal: [0, 5000],
  servings: [1, 20],
  cats: [1, 5],
  ingredients: [1, 40],
  ingredientName: [1, 80],
  amount: [0, 100000],
  steps: [1, 30],
  step: [3, 600],
  photoBytes: 5 * 1024 * 1024,
};
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

const CAT_IDS = new Set(RECIPE_CATEGORIES.map((c) => c.id));
const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const cleanBlock = (v) => String(v ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();

function text(v, [min, max], errors, field, { block = false, required = true } = {}) {
  const s = block ? cleanBlock(v) : clean(v);
  if (!s) {
    if (required) errors[field] = "required";
    return s;
  }
  const n = [...s].length;
  if (n < min) errors[field] = "too_short";
  else if (n > max) errors[field] = "too_long";
  return s;
}

function int(v, [min, max], errors, field, { required = true } = {}) {
  if (v === "" || v == null) {
    if (required) errors[field] = "required";
    return null;
  }
  const n = Number(v);
  if (!Number.isInteger(n)) errors[field] = "invalid";
  else if (n < min || n > max) errors[field] = "range";
  return n;
}

export function validateRecipe(input = {}) {
  const errors = {};
  const title = text(input.title, LIMITS.title, errors, "title");
  const author = text(input.author, LIMITS.author, errors, "author", { required: false });
  const minutes = int(input.minutes, LIMITS.minutes, errors, "minutes");
  const servings = int(input.servings, LIMITS.servings, errors, "servings");
  const kcal = int(input.kcal, LIMITS.kcal, errors, "kcal", { required: false });
  const cost = COSTS.includes(input.cost) ? input.cost : ((errors.cost = input.cost ? "invalid" : "required"), null);

  const cats = [...new Set(Array.isArray(input.cats) ? input.cats.map(String) : [])];
  if (!cats.length) errors.cats = "required";
  else if (cats.some((c) => !CAT_IDS.has(c))) errors.cats = "invalid";
  else if (cats.length > LIMITS.cats[1]) errors.cats = "too_many";

  const rawIngredients = Array.isArray(input.ingredients) ? input.ingredients : [];
  const ingredients = [];
  rawIngredients.forEach((row, i) => {
    const name = clean(row?.name);
    const amountRaw = row?.amount;
    const unit = UNITS.includes(row?.unit) ? row.unit : "";
    if (!name && (amountRaw === "" || amountRaw == null)) return; // an empty row is ignored
    const key = `ingredients.${i}`;
    if (!name) errors[key] = "required";
    else if ([...name].length > LIMITS.ingredientName[1]) errors[key] = "too_long";
    let amount = null;
    if (amountRaw !== "" && amountRaw != null) {
      amount = Number(String(amountRaw).replace(",", "."));
      if (!Number.isFinite(amount) || amount <= LIMITS.amount[0] || amount > LIMITS.amount[1]) errors[key] = "invalid";
    }
    ingredients.push({ amount, unit, name });
  });
  if (!ingredients.length) errors.ingredients = "required";
  else if (ingredients.length > LIMITS.ingredients[1]) errors.ingredients = "too_many";

  const rawSteps = Array.isArray(input.steps) ? input.steps : [];
  const steps = [];
  rawSteps.forEach((s, i) => {
    const step = cleanBlock(s);
    if (!step) return;
    if ([...step].length < LIMITS.step[0]) errors[`steps.${i}`] = "too_short";
    else if ([...step].length > LIMITS.step[1]) errors[`steps.${i}`] = "too_long";
    steps.push(step);
  });
  if (!steps.length) errors.steps = "required";
  else if (steps.length > LIMITS.steps[1]) errors.steps = "too_many";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { title, author, minutes, servings, kcal, cost, cats, ingredients, steps } };
}

export function checkPhoto(file) {
  if (!file || !file.size) return null;
  if (!PHOTO_TYPES.includes(file.type)) return "photo_type";
  if (file.size > LIMITS.photoBytes) return "photo_size";
  return null;
}
