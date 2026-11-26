// Sample data for the design. The backend replaces this with /api/* later.
// tone: one of peach, sage, butter, berry, sky, lavender (see tokens-brand.css). photo: the picture of the recipe (any size, any colors); art: a name from components/art.js, used only by the category icons.
// cost: "cheap" | "mid". The category chips match on `tags` (built from `cats`, minutes and cost).

export const CATEGORIES = [
  { id: "all", art: "mix", tone: "peach" },
  { id: "t15", art: "stopwatch", tone: "butter" },
  { id: "cheap", art: "tomato", tone: "berry" },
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

// cats: the categories a recipe belongs to (the first one is the label on its card)
const tagsOf = (r) => [...r.cats, r.minutes <= 15 && "t15", r.cost === "cheap" && "cheap"].filter(Boolean).join(" ");
const withTags = (list) => list.map((r) => ({ ...r, tags: tagsOf(r) }));

// shortest first: the time is what this site is about
export const POPULAR = withTags([
  { id: "mug-cake", title: { mn: "Аяганы шоколадтай бялуу", en: "Chocolate mug cake" }, tone: "berry", minutes: 5, kcal: 320, cost: "cheap", cats: ["dessert", "baked", "snacks"], rating: 4.7, photo: "/assets/recipes/mug-cake.webp" },
  { id: "orange-juice", title: { mn: "Шинэхэн жүржийн шүүс", en: "Fresh orange juice" }, tone: "butter", minutes: 5, kcal: 110, cost: "cheap", cats: ["drinks", "healthy", "breakfast"], rating: 4.5, photo: "/assets/recipes/orange-juice.webp" },
  { id: "spicy-tofu", title: { mn: "Халуун ногоотой тофу", en: "Spicy tofu" }, tone: "sage", minutes: 15, kcal: 240, cost: "cheap", cats: ["vegetarian", "fried", "healthy", "lunch"], rating: 4.5, photo: "/assets/recipes/spicy-tofu.webp" },
  { id: "carrot-soup", title: { mn: "Лууванны зөөлөн шөл", en: "Creamy carrot soup" }, tone: "peach", minutes: 25, kcal: 190, cost: "cheap", cats: ["soup", "boiled", "vegetarian"], rating: 4.6, photo: "/assets/recipes/carrot-soup.webp" },
  { id: "tomato-soup", title: { mn: "Улаан лолийн шөл", en: "Tomato soup" }, tone: "berry", minutes: 25, kcal: 220, cost: "cheap", cats: ["soup", "boiled", "vegetarian"], rating: 4.8, photo: "/assets/recipes/tomato-soup.webp" },
  { id: "potato-soup", title: { mn: "Төмс луувантай шөл", en: "Potato and carrot soup" }, tone: "sky", minutes: 25, kcal: 210, cost: "cheap", cats: ["soup", "boiled", "dinner", "vegetarian"], rating: 4.7, photo: "/assets/recipes/potato-soup.webp" },
  { id: "khuushuur", title: { mn: "Хуушуур", en: "Khuushuur" }, tone: "peach", minutes: 30, kcal: 540, cost: "cheap", cats: ["fried", "snacks", "dinner"], rating: 4.8, photo: "/assets/recipes/khuushuur.webp" },
  { id: "buuz", title: { mn: "Бууз", en: "Buuz" }, tone: "lavender", minutes: 30, kcal: 520, cost: "cheap", cats: ["steamed", "dinner"], rating: 4.9, photo: "/assets/recipes/buuz.webp" },
  { id: "grilled-chicken", title: { mn: "Шарсан тахианы цээж", en: "Grilled chicken breast" }, tone: "peach", minutes: 30, kcal: 410, cost: "mid", cats: ["grilled", "dinner", "healthy"], rating: 4.7, photo: "/assets/recipes/grilled-chicken.webp" },
  { id: "cheeseburger", title: { mn: "Хурдан чийзбургер", en: "Quick cheeseburger" }, tone: "butter", minutes: 30, kcal: 680, cost: "mid", cats: ["fast", "grilled", "dinner"], rating: 4.9, photo: "/assets/recipes/cheeseburger.webp" },
]);

export const NEWEST = [
  { id: "egg-ramen", title: { mn: "Өндөгтэй рамен", en: "Egg ramen" }, tone: "butter", minutes: 15, kcal: 450, cost: "cheap", cats: ["soup", "boiled", "fast"], rating: 4.6, photo: "/assets/recipes/egg-ramen.webp" },
  { id: "mushroom-soup", title: { mn: "Мөөгтэй шөл", en: "Mushroom soup" }, tone: "sky", minutes: 25, kcal: 220, cost: "cheap", cats: ["soup", "vegetarian", "lunch"], rating: 4.6, photo: "/assets/recipes/mushroom-soup.webp" },
  { id: "chicken-noodle-soup", title: { mn: "Тахианы махтай гоймонтой шөл", en: "Chicken noodle soup" }, tone: "butter", minutes: 30, kcal: 310, cost: "mid", cats: ["soup", "boiled", "dinner"], rating: 4.8, photo: "/assets/recipes/chicken-noodle-soup.webp" },
  { id: "celery-juice", title: { mn: "Цэлгэр ногоон шүүс", en: "Green celery juice" }, tone: "sage", minutes: 5, kcal: 60, cost: "cheap", cats: ["drinks", "healthy", "vegetarian"], rating: 4.4, photo: "/assets/recipes/celery-juice.webp" },
];

// Recipe of the day: rotates daily through the best-rated full recipes (until ads take this slot).
const PAN_PIZZA = { id: "pan-pizza", title: { mn: "Тавган пицца", en: "Pan pizza" }, tone: "butter", minutes: 30, kcal: 620, cost: "mid", cats: ["fast", "baked", "dinner"], rating: 4.9, photo: "/assets/recipes/pan-pizza.webp" };
const TOP_COUNT = 5;

// every recipe, newest first (the Recipes page)
export const ALL_RECIPES = withTags([...NEWEST, PAN_PIZZA, ...POPULAR]);

export function featuredToday(now = new Date()) {
  const pool = withTags([...POPULAR, PAN_PIZZA].filter((r) => r.kcal && r.cost && r.cats && r.photo));
  const top = pool.sort((a, b) => b.rating - a.rating || a.id.localeCompare(b.id)).slice(0, TOP_COUNT);
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
  return top[day % top.length];
}
