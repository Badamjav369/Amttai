// A recipe someone adds is written in one language; this fills in the other (Mongolian ↔ English) with Workers AI
// (wrangler.jsonc "ai" → env.AI). It runs after the answer is sent (ctx.waitUntil), so adding a recipe never waits on
// it, and a failed or odd translation changes nothing: the recipe then shows its own text in both languages.
// Without env.AI (`npm run dev` with no Cloudflare key, the tests) nothing happens.
//   translateRecipe(env, id)   reads the recipe, translates its title, its short word about the dish (when it has one),
//                              ingredient names, steps and their subtitles (when it has any), writes the other side
const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const MAX = { title: 120, about: 400, name: 80, step: 600, section: 80 }; // the columns' limits (db/migrations/0001_init.sql, 0014_about.sql, 0015_sections.sql)

// the language it was written in: more Cyrillic letters than Latin → Mongolian
export const sourceLang = (texts) => {
  const all = texts.join(" ");
  const cyr = (all.match(/\p{Script=Cyrillic}/gu) || []).length;
  const lat = (all.match(/\p{Script=Latin}/gu) || []).length;
  return cyr >= lat ? "mn" : "en";
};

const NAMES = { mn: "Mongolian (Cyrillic script)", en: "English" };
const prompt = (from, to, data) => [
  {
    role: "system",
    content: `You translate cooking recipes from ${NAMES[from]} to ${NAMES[to]}. Write the way a home cook speaks: short, plain, natural words, never word-for-word. Keep every number, time and amount exactly. Keep dish names people know (e.g. buuz, khuushuur, ramen) as the usual name in ${NAMES[to]}. Answer with JSON only, the same shape and the same number of items: {"title": string, "about": string (only when it is given), "ingredients": [string], "steps": [string], "sections": [string] (only when it is given: the subtitles the ingredients and steps are grouped under)}.`,
  },
  { role: "user", content: JSON.stringify(data) },
];

// the model's answer as text, whichever shape the model gives it in
const answerText = (out) => {
  const r = out?.response ?? out?.choices?.[0]?.message?.content ?? out?.result?.response ?? "";
  return typeof r === "string" ? r : JSON.stringify(r);
};

// the translation, checked: same number of items, every text present and within its column's limit; otherwise null
export function readAnswer(text, data) {
  try {
    const body = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const ok = (s, max) => typeof s === "string" && s.trim().length > 0 && s.trim().length <= max;
    if (!ok(body.title, MAX.title)) return null;
    if (data.about != null && !ok(body.about, MAX.about)) return null;
    if (!Array.isArray(body.ingredients) || body.ingredients.length !== data.ingredients.length || !body.ingredients.every((s) => ok(s, MAX.name))) return null;
    if (!Array.isArray(body.steps) || body.steps.length !== data.steps.length || !body.steps.every((s) => ok(s, MAX.step))) return null;
    if (data.sections && (!Array.isArray(body.sections) || body.sections.length !== data.sections.length || !body.sections.every((s) => ok(s, MAX.section)))) return null;
    return {
      title: body.title.trim(),
      ...(data.about != null && { about: body.about.trim() }),
      ingredients: body.ingredients.map((s) => s.trim()),
      steps: body.steps.map((s) => s.trim()),
      ...(data.sections && { sections: body.sections.map((s) => s.trim()) }),
    };
  } catch {
    return null;
  }
}

export async function translateRecipe(env, id) {
  if (!env.AI) return;
  const db = env.DB;
  const [recipe, ingredients, steps] = await Promise.all([
    db.prepare("SELECT title_mn, title_en, about_mn FROM recipes WHERE id = ?").bind(id).first(),
    db.prepare("SELECT position, name_mn, name_en, section_mn FROM ingredients WHERE recipe_id = ? ORDER BY position").bind(id).all(),
    db.prepare("SELECT position, text_mn, text_en, section_mn FROM steps WHERE recipe_id = ? ORDER BY position").bind(id).all(),
  ]);
  if (!recipe) return;
  // a new or changed recipe has the same text on both sides: that text is what was written
  // each subtitle once, in the order it first comes (the same name can head ingredients and steps)
  const sections = [...new Set([...ingredients.results, ...steps.results].map((r) => r.section_mn).filter(Boolean))];
  const data = {
    title: recipe.title_mn,
    ...(recipe.about_mn && { about: recipe.about_mn }),
    ingredients: ingredients.results.map((i) => i.name_mn),
    steps: steps.results.map((s) => s.text_mn),
    ...(sections.length && { sections }),
  };
  const from = sourceLang([data.title, data.about ?? "", ...data.ingredients, ...data.steps, ...sections]);
  const to = from === "mn" ? "en" : "mn";

  let done;
  try {
    done = readAnswer(answerText(await env.AI.run(MODEL, { messages: prompt(from, to, data), max_tokens: 4096, temperature: 0.2 })), data);
  } catch (err) {
    console.warn(`[translate] ${id}: ${err.message}`);
    return;
  }
  if (!done) return void console.warn(`[translate] ${id}: the answer did not fit the recipe`);

  // each row only if its text is still what was translated (an edit in the meantime wins)
  const side = (col) => `${col}_${to}`;
  const was = (col) => `${col}_${from}`;
  const keep = (col) => `${col}_${from} = ?`;
  await db.batch([
    db.prepare(`UPDATE recipes SET ${side("title")} = ?, ${was("title")} = ? WHERE id = ? AND title_mn = ?`).bind(done.title, data.title, id, data.title),
    ...(done.about ? [db.prepare(`UPDATE recipes SET ${side("about")} = ?, ${was("about")} = ? WHERE id = ? AND about_mn = ?`).bind(done.about, data.about, id, data.about)] : []),
    ...done.ingredients.map((name, n) =>
      db.prepare(`UPDATE ingredients SET ${side("name")} = ?, ${was("name")} = ? WHERE recipe_id = ? AND position = ? AND name_mn = ?`).bind(name, data.ingredients[n], id, ingredients.results[n].position, data.ingredients[n]),
    ),
    // a subtitle is changed on every row it heads, in both tables
    ...(done.sections ?? []).flatMap((name, n) =>
      ["ingredients", "steps"].map((table) =>
        db.prepare(`UPDATE ${table} SET ${side("section")} = ?, ${was("section")} = ? WHERE recipe_id = ? AND section_mn = ?`).bind(name, sections[n], id, sections[n]),
      ),
    ),
    ...done.steps.map((text, n) =>
      db.prepare(`UPDATE steps SET ${side("text")} = ?, ${was("text")} = ? WHERE recipe_id = ? AND position = ? AND text_mn = ?`).bind(text, data.steps[n], id, steps.results[n].position, data.steps[n]),
    ),
  ]);
}
