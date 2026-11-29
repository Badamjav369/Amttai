// The categories (chips on the home and Recipes pages). The recipes themselves come from the backend (/api/recipes).
// art: a name from components/art.js; tone: one of TONES (tokens-brand.css). The label is t(`filter.<id>`).
// "all", "t15" and "few" are not stored on a recipe: they are worked out from its minutes and ingredient count (tagsOf).

export const TONES = ["peach", "sage", "butter", "berry", "sky", "lavender"];

export const CATEGORIES = [
  { id: "all", art: "mix", tone: "peach" },
  { id: "t15", art: "stopwatch", tone: "butter" },
  { id: "few", art: "tomato", tone: "berry" },
  { id: "breakfast", art: "egg", tone: "butter" },
  { id: "lunch", art: "poke", tone: "sage" },
  { id: "dinner", art: "chicken", tone: "peach" },
  { id: "soup", art: "soup", tone: "sky" },
  { id: "baked", art: "pizza", tone: "butter" },
  { id: "fried", art: "noodles", tone: "peach" },
  { id: "boiled", art: "carrot", tone: "sage" },
  { id: "grilled", art: "pepper", tone: "berry" },
  { id: "steamed", art: "dumpling", tone: "lavender" },
  { id: "fast", art: "burger", tone: "butter" },
  { id: "vegetarian", art: "leaf", tone: "sage" },
  { id: "healthy", art: "fruit", tone: "lavender" },
  { id: "dessert", art: "cake", tone: "berry" },
  { id: "snacks", art: "donut", tone: "lavender" },
  { id: "drinks", art: "drink", tone: "sky" },
];

const DERIVED = new Set(["all", "t15", "few"]);
// the categories a person can pick for a recipe
export const RECIPE_CATEGORIES = CATEGORIES.filter((c) => !DERIVED.has(c.id));
export const toneOf = (catId) => CATEGORIES.find((c) => c.id === catId)?.tone ?? "peach";

// a recipe with this many ingredients or fewer is "few"
export const FEW = 6;

// every chip a recipe matches: its own categories, plus "t15" and "few" when they apply
export const tagsOf = (r) => [...r.cats, r.minutes <= 15 && "t15", r.ingredientCount <= FEW && "few"].filter(Boolean);
