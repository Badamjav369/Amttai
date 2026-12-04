// What a valid recipe is. One module for both sides: the add-recipe form checks with it before sending, and the
// backend checks again with the same rules (the server never trusts the browser). Pure: no DOM, no fetch.
// validateRecipe(input) → { ok: true, value } | { ok: false, errors: { field: code } }
// codes: required · too_short · too_long · range · invalid · too_many
// Ingredients and steps can be split under subtitles ("Filling", "Dipping sauce"): a { heading: "…" } item in either
// list starts a section, and every row after it belongs to it until the next heading. In the value a section is a
// name on each row (ingredient.section, stepSections[n]), never a row of its own, so counting the ingredients or
// scaling their amounts is the same with or without them.
import { RECIPE_CATEGORIES } from "../data/categories.js";

export const UNITS = ["", "g", "kg", "ml", "l", "pcs", "tbsp", "tsp", "cup", "pinch", "slice", "clove"];
export const LIMITS = {
  title: [3, 80],
  about: [10, 300],
  minutes: [1, 600],
  kcal: [0, 5000],
  servings: [1, 20],
  cats: [1, 5],
  ingredients: [1, 40],
  ingredientName: [1, 80],
  amount: [0, 100000],
  steps: [1, 30],
  step: [3, 600],
  section: [1, 60], // a subtitle's length
  sections: 10, // subtitles in one list
  photoBytes: 5 * 1024 * 1024,
};
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

const CAT_IDS = new Set(RECIPE_CATEGORIES.map((c) => c.id));
const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const cleanBlock = (v) => String(v ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
const isHeading = (row) => row != null && typeof row === "object" && "heading" in row;

// a subtitle row: its cleaned text, with an error when it is empty (fill it in or take it away), too long or one too many
function heading(row, key, count, errors) {
  const name = clean(row.heading);
  if (!name) errors[key] = "required";
  else if ([...name].length > LIMITS.section[1]) errors[key] = "too_long";
  else if (count > LIMITS.sections) errors[key] = "too_many";
  return name || null;
}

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
  const about = text(input.about, LIMITS.about, errors, "about", { required: false }) || null; // optional
  const minutes = int(input.minutes, LIMITS.minutes, errors, "minutes");
  const servings = int(input.servings, LIMITS.servings, errors, "servings");
  const kcal = int(input.kcal, LIMITS.kcal, errors, "kcal", { required: false });

  const cats = [...new Set(Array.isArray(input.cats) ? input.cats.map(String) : [])];
  if (!cats.length) errors.cats = "required";
  else if (cats.some((c) => !CAT_IDS.has(c))) errors.cats = "invalid";
  else if (cats.length > LIMITS.cats[1]) errors.cats = "too_many";

  const rawIngredients = Array.isArray(input.ingredients) ? input.ingredients : [];
  const ingredients = [];
  let section = null;
  let headings = 0;
  rawIngredients.forEach((row, i) => {
    if (isHeading(row)) return void (section = heading(row, `ingredients.${i}`, ++headings, errors));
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
    ingredients.push(section ? { amount, unit, name, section } : { amount, unit, name });
  });
  if (!ingredients.length) errors.ingredients = "required";
  else if (ingredients.length > LIMITS.ingredients[1]) errors.ingredients = "too_many";

  const rawSteps = Array.isArray(input.steps) ? input.steps : [];
  const steps = [];
  const stepSections = [];
  section = null;
  headings = 0;
  rawSteps.forEach((s, i) => {
    if (isHeading(s)) return void (section = heading(s, `steps.${i}`, ++headings, errors));
    const step = cleanBlock(s);
    if (!step) return;
    if ([...step].length < LIMITS.step[0]) errors[`steps.${i}`] = "too_short";
    else if ([...step].length > LIMITS.step[1]) errors[`steps.${i}`] = "too_long";
    steps.push(step);
    stepSections.push(section);
  });
  if (!steps.length) errors.steps = "required";
  else if (steps.length > LIMITS.steps[1]) errors.steps = "too_many";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { title, about, minutes, servings, kcal, cats, ingredients, steps, stepSections } };
}

export function checkPhoto(file) {
  if (!file || !file.size) return null;
  if (!PHOTO_TYPES.includes(file.type)) return "photo_type";
  if (file.size > LIMITS.photoBytes) return "photo_size";
  return null;
}
