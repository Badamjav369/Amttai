// A readable id for a new recipe, from its title: "Хонины шөл" → "khoniny-shul-k3f9". Mongolian Cyrillic is
// written in Latin letters; the 4 random characters at the end keep two recipes with the same name apart.
const CYRILLIC = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m",
  н: "n", о: "o", ө: "u", п: "p", р: "r", с: "s", т: "t", у: "u", ү: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh",
  щ: "sh", ъ: "", ы: "y", ь: "i", э: "e", ю: "yu", я: "ya",
};

export function slugify(title) {
  const latin = [...String(title).toLowerCase()].map((ch) => CYRILLIC[ch] ?? ch).join("");
  return latin
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

export function newRecipeId(title, random = crypto.getRandomValues(new Uint8Array(4))) {
  const suffix = [...random].map((b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("");
  return `${slugify(title) || "recipe"}-${suffix}`;
}
