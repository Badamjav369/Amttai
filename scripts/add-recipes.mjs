// Your own recipes, with their photos, into the site under your account — in Mongolian and English as written in the
// file, checked by the same rules as the add-recipe form. A recipe you already have (same Mongolian title) is not added
// again, only its short word about the dish ("about") is filled in or changed when the file has a different one, so it
// is safe to run again. At the end it names your recipes on that site that still have no "about".
//   npm run add-recipes -- --email you@gmail.com                 the live site (Cloudflare D1 + R2, through wrangler)
//   npm run add-recipes -- --email you@gmail.com --local         the local site (.data/; stop `npm run dev` first)
//   --file Images/recipes.json   (default) the recipes; each "photo" is a file next to it
// The account must already exist (sign in once on that site first).
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateRecipe } from "../frontend/js/core/recipe-rules.js";
import { toneOf } from "../frontend/js/data/categories.js";
import { newRecipeId } from "../backend/slug.js";
import { MEDIA_PREFIX, newMediaKey, sniffImage } from "../backend/media.js";

const DB = "amttai-db";
const BUCKET = "amttai-media";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MAX_EN = { title: 120, about: 400, name: 80, step: 600 }; // the English columns' limits (db/migrations/0001_init.sql, 0014_about.sql)

// a recipe from the file → the rows it becomes (the same tables and columns as backend/recipes.js createRecipe)
export function rowsOf(r, user, { id, key, createdAt }) {
  return [
    [
      "INSERT INTO recipes (id, user_id, author, title_mn, title_en, about_mn, about_en, tone, minutes, servings, kcal, photo, media_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, user.id, user.name, r.title.mn, r.title.en, r.about?.mn ?? null, r.about?.en ?? null, toneOf(r.cats[0]), r.minutes, r.servings, r.kcal ?? null, key ? MEDIA_PREFIX + key : null, key, createdAt],
    ],
    ...r.cats.map((c, n) => ["INSERT INTO recipe_categories (recipe_id, category_id, position) VALUES (?, ?, ?)", [id, c, n]]),
    ...r.ingredients.map(([amount, unit, mn, en], n) => ["INSERT INTO ingredients (recipe_id, position, amount, unit, name_mn, name_en) VALUES (?, ?, ?, ?, ?, ?)", [id, n, amount, unit, mn, en]]),
    ...r.steps.map(([mn, en], n) => ["INSERT INTO steps (recipe_id, position, text_mn, text_en) VALUES (?, ?, ?, ?)", [id, n, mn, en]]),
  ];
}

// a recipe you already have: its short word about the dish, both languages
export const aboutRow = (r, user) => ["UPDATE recipes SET about_mn = ?, about_en = ? WHERE user_id = ? AND title_mn = ?", [r.about.mn, r.about.en, user.id, r.title.mn]];

// what is wrong with a recipe from the file, or null: the form's rules for the Mongolian side, lengths for the English
export function problemsOf(r) {
  const check = validateRecipe({
    title: r.title?.mn,
    about: r.about?.mn, // optional: { "mn": …, "en": … }
    minutes: r.minutes,
    servings: r.servings,
    kcal: r.kcal,
    cats: r.cats,
    ingredients: (r.ingredients ?? []).map(([amount, unit, name]) => ({ amount, unit, name })),
    steps: (r.steps ?? []).map(([mn]) => mn),
  });
  const errors = check.ok ? {} : { ...check.errors };
  const en = [r.title?.en, ...(r.about?.mn ? [r.about.en] : []), ...(r.ingredients ?? []).map((i) => i[3]), ...(r.steps ?? []).map((s) => s[1])];
  const limits = [MAX_EN.title, ...(r.about?.mn ? [MAX_EN.about] : []), ...(r.ingredients ?? []).map(() => MAX_EN.name), ...(r.steps ?? []).map(() => MAX_EN.step)];
  en.forEach((s, i) => {
    if (typeof s !== "string" || !s.trim() || [...s].length > limits[i]) errors[`en.${i}`] = "missing or too long";
  });
  return Object.keys(errors).length ? errors : null;
}

const sqlValue = (v) => (v == null ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const inline = ([sql, params]) => {
  let i = 0;
  return sql.replace(/\?/g, () => sqlValue(params[i++]));
};

// wrangler from node_modules; on Windows npx needs a shell, so arguments with spaces are quoted
const quote = (a) => (process.platform === "win32" && /[\s"'&|<>^()]/.test(a) ? `"${a.replaceAll('"', '\\"')}"` : a);
function wrangler(args) {
  const run = spawnSync("npx", ["wrangler", ...args].map(quote), { encoding: "utf8", shell: process.platform === "win32", cwd: ROOT });
  if (run.status !== 0) throw new Error(`wrangler ${args.slice(0, 3).join(" ")} failed:\n${run.stdout}${run.stderr}`);
  return run.stdout;
}
const remoteQuery = (sql) => {
  const out = wrangler(["d1", "execute", DB, "--remote", "--json", "--command", sql]);
  return JSON.parse(out.slice(out.indexOf("[")))[0].results;
};

async function main() {
  const arg = (name) => {
    const at = process.argv.indexOf(name);
    return at > 0 ? process.argv[at + 1] : null;
  };
  const email = arg("--email")?.trim().toLowerCase();
  const file = resolve(ROOT, arg("--file") ?? "Images/recipes.json");
  const local = process.argv.includes("--local");
  if (!email) throw new Error("Give your account's email: npm run add-recipes -- --email you@gmail.com");

  const recipes = JSON.parse(await readFile(file, "utf8"));
  for (const r of recipes) {
    const wrong = problemsOf(r);
    if (wrong) throw new Error(`"${r.title?.mn}" needs fixing: ${JSON.stringify(wrong)}`);
  }

  // the place: the live site through wrangler, or the local files
  let site;
  if (local) {
    const { openD1, openR2 } = await import("./local-bindings.mjs");
    const db = openD1(join(ROOT, ".data", "dev.sqlite"), join(ROOT, "db", "migrations"));
    const media = openR2(join(ROOT, ".data", "media"));
    site = {
      query: async (sql, ...params) => (await db.prepare(sql).bind(...params).all()).results,
      put: (key, bytes, type) => media.put(key, bytes, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } }),
      write: (rows) => db.batch(rows.map(([sql, params]) => db.prepare(sql).bind(...params))),
    };
  } else {
    const scratch = mkdtempSync(join(tmpdir(), "amttai-"));
    site = {
      query: async (sql, ...params) => remoteQuery(inline([sql, params])),
      put: async (key, bytes, type, path) =>
        wrangler(["r2", "object", "put", `${BUCKET}/${key}`, "--file", path, "--content-type", type, "--cache-control", "public, max-age=31536000, immutable", "--remote"]),
      write: async (rows) => {
        const sqlFile = join(scratch, "recipe.sql");
        writeFileSync(sqlFile, rows.map((row) => `${inline(row)};`).join("\n"));
        wrangler(["d1", "execute", DB, "--remote", "--file", sqlFile]);
      },
    };
  }

  const [user] = await site.query("SELECT id, name FROM users WHERE email = ?", email);
  if (!user) throw new Error(`No account with ${email} on ${local ? "the local" : "the live"} site: sign in there once first`);
  const have = new Map((await site.query("SELECT title_mn, about_mn FROM recipes WHERE user_id = ?", user.id)).map((r) => [r.title_mn, r.about_mn]));
  console.log(`${user.name} (${email}) · ${local ? "local" : "live"} site`);

  let added = 0;
  let changed = 0;
  const now = Date.now();
  for (const [n, r] of recipes.entries()) {
    if (have.has(r.title.mn)) {
      if (r.about?.mn && have.get(r.title.mn) !== r.about.mn) {
        await site.write([aboutRow(r, user)]);
        console.log(`  ~ ${r.title.mn} (about)`);
        changed++;
      } else console.log(`  = ${r.title.mn} (already there)`);
      continue;
    }
    const id = newRecipeId(r.title.en);
    let key = null;
    if (r.photo) {
      const path = join(dirname(file), r.photo);
      const bytes = await readFile(path);
      const type = sniffImage(bytes);
      if (!type) throw new Error(`${r.photo} is not a JPEG, PNG, WebP or AVIF picture`);
      if (bytes.length > 5 * 1024 * 1024) throw new Error(`${r.photo} is larger than 5 MB`);
      key = newMediaKey(id);
      await site.put(key, bytes, type, path);
    }
    // newest first in the list: the first recipe of the file gets the latest time
    await site.write(rowsOf(r, user, { id, key, createdAt: new Date(now - n * 60_000).toISOString() }));
    console.log(`  + ${r.title.mn}  →  /recipe/${id}`);
    added++;
  }
  console.log(`Done: ${added} added, ${changed} about changed, ${recipes.length - added - changed} as they were.`);
  const bare = await site.query("SELECT title_mn FROM recipes WHERE user_id = ? AND about_mn IS NULL ORDER BY created_at DESC", user.id);
  if (bare.length) console.log(`Still no about: ${bare.map((r) => r.title_mn).join(" · ")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`\n✗ ${err.message}`);
    process.exit(1);
  });
}
