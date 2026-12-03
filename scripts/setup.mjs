// The Cloudflare side, once: `npm run setup`. Safe to run again — what already exists is kept.
//   1. signs in to Cloudflare (a browser opens) if wrangler is not signed in yet
//   2. creates the database (D1 amttai-db) and the photo store (R2 amttai-media) if they are not there
//   3. writes the database's id into wrangler.jsonc, and GOOGLE_CLIENT_ID from .dev.vars if wrangler.jsonc has none
// Then: `npm run deploy` (the database schema, then the Worker).
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";

const DB = "amttai-db";
const BUCKET = "amttai-media";
const CONFIG = new URL("../wrangler.jsonc", import.meta.url);

// wrangler from node_modules; quiet: the output comes back instead of going to the terminal (stdout alone: the answer;
// out: everything, for an error)
const wrangler = (args, { quiet = true } = {}) => {
  const run = spawnSync("npx", ["wrangler", ...args], { encoding: "utf8", shell: process.platform === "win32", stdio: quiet ? "pipe" : "inherit" });
  return { ok: run.status === 0, stdout: run.stdout ?? "", out: `${run.stdout ?? ""}${run.stderr ?? ""}` };
};
const stop = (message, out = "") => {
  console.error(`\n✗ ${message}\n${out}`);
  process.exit(1);
};

// 1. signed in
if (/not authenticated|not logged in/i.test(wrangler(["whoami"]).out)) {
  console.log("Cloudflare-д нэвтэрнэ (browser нээгдэнэ)…");
  if (!wrangler(["login"], { quiet: false }).ok) stop("Cloudflare-д нэвтэрсэнгүй.");
}

// 2. the database and the photo store
const list = () => {
  const { ok, stdout, out } = wrangler(["d1", "list", "--json"]);
  if (!ok) stop("D1 жагсаалт авч чадсангүй.", out);
  return JSON.parse(stdout.slice(stdout.search(/^\[/m))).find((d) => d.name === DB);
};
let db = list();
if (!db) {
  const made = wrangler(["d1", "create", DB]);
  if (!made.ok) stop(`${DB} үүсгэж чадсангүй.`, made.out);
  db = list();
}
console.log(`✓ D1 ${DB}: ${db.uuid}`);

const bucket = wrangler(["r2", "bucket", "create", BUCKET]);
if (!bucket.ok && !/already exists|already own/i.test(bucket.out)) stop(`${BUCKET} үүсгэж чадсангүй (R2-г Cloudflare dashboard дээр нэг удаа идэвхжүүлэх хэрэгтэй байж магадгүй).`, bucket.out);
console.log(`✓ R2 ${BUCKET}`);

// 3. wrangler.jsonc
let config = await readFile(CONFIG, "utf8");
config = config.replace(/"database_id":\s*"[^"]*"/, `"database_id": "${db.uuid}"`);
const local = await readFile(new URL("../.dev.vars", import.meta.url), "utf8").catch(() => "");
const google = local.match(/^GOOGLE_CLIENT_ID=(.+)$/m)?.[1].trim();
if (google && /"GOOGLE_CLIENT_ID":\s*""/.test(config)) {
  config = config.replace(/"GOOGLE_CLIENT_ID":\s*""/, `"GOOGLE_CLIENT_ID": "${google}"`);
  console.log("✓ GOOGLE_CLIENT_ID (.dev.vars-аас)");
}
await writeFile(CONFIG, config);
console.log("✓ wrangler.jsonc\n\nДараа нь: npm run deploy");
