// Local stand-ins for the two Cloudflare bindings the backend uses, so `npm run dev` and the tests run with plain
// Node (no wrangler, no network):
//   openD1(file)   → env.DB    SQLite from Node itself (node:sqlite), the same engine D1 runs. Applies
//                              db/migrations/*.sql in order, once each, like `wrangler d1 migrations apply`.
//   openR2(dir)    → env.MEDIA a folder on disk: <dir>/<key> holds the bytes, <dir>/<key>.meta.json the metadata.
// Only the calls the backend makes are here: prepare().bind().all() / first() / run(), batch(), and put / get / delete.
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve, sep } from "node:path";

export function openD1(file, migrationsDir) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
  const done = new Set(db.prepare("SELECT name FROM d1_migrations").all().map((r) => r.name));
  for (const name of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    db.exec("BEGIN");
    try {
      db.exec(readFileSync(join(migrationsDir, name), "utf8"));
      db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(name);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw new Error(`migration ${name} failed: ${err.message}`);
    }
  }

  const plain = (row) => (row ? { ...row } : null);
  const statement = (sql, params = []) => ({
    sql,
    params,
    bind: (...next) => statement(sql, next.map((v) => (v === undefined ? null : v))),
    async all() {
      return { success: true, results: db.prepare(sql).all(...params).map(plain), meta: {} };
    },
    async first(column) {
      const row = plain(db.prepare(sql).get(...params));
      return column ? (row?.[column] ?? null) : row;
    },
    async run() {
      const r = db.prepare(sql).run(...params);
      return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  // batch([...]): all the statements, one transaction, one result each (like D1)
  const batch = async (list) => {
    db.exec("BEGIN");
    try {
      const out = list.map((s) => ({ success: true, results: db.prepare(s.sql).all(...s.params).map(plain), meta: {} }));
      db.exec("COMMIT");
      return out;
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  };
  return { prepare: (sql) => statement(sql), batch, close: () => db.close() };
}

export function openR2(dir) {
  const root = resolve(dir);
  const pathOf = (key) => {
    const file = resolve(root, key);
    if (!file.startsWith(root + sep)) throw new Error("bad key");
    return file;
  };
  return {
    async put(key, value, { httpMetadata = {} } = {}) {
      const bytes = Buffer.from(value instanceof ArrayBuffer ? new Uint8Array(value) : value);
      const file = pathOf(key);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, bytes);
      const etag = createHash("md5").update(bytes).digest("hex");
      await writeFile(file + ".meta.json", JSON.stringify({ httpMetadata, etag, size: bytes.length }));
      return { key, size: bytes.length, etag, httpEtag: `"${etag}"` };
    },
    async get(key) {
      try {
        const file = pathOf(key);
        const [bytes, meta] = await Promise.all([readFile(file), readFile(file + ".meta.json", "utf8").then(JSON.parse)]);
        return {
          key,
          size: bytes.length,
          httpEtag: `"${meta.etag}"`,
          body: new Blob([bytes]).stream(),
          writeHttpMetadata(headers) {
            if (meta.httpMetadata.contentType) headers.set("content-type", meta.httpMetadata.contentType);
          },
        };
      } catch {
        return null;
      }
    },
    async delete(key) {
      const file = pathOf(key);
      await Promise.all([rm(file, { force: true }), rm(file + ".meta.json", { force: true })]);
    },
  };
}

// Workers AI (env.AI) for `npm run dev`, through Cloudflare's REST API: .dev.vars CLOUDFLARE_ACCOUNT_ID and
// CLOUDFLARE_API_TOKEN (a token with "Workers AI: Read"). Answers like the binding does (the result alone).
export const openAI = (account, token) => ({
  async run(model, input) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${model}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.success) throw new Error(`Workers AI answered ${res.status} ${JSON.stringify(body.errors ?? "")}`);
    return body.result;
  },
});
