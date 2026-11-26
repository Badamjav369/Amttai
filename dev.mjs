// One command for development: npm run dev  →  http://localhost:5173
//   - frontend and backend on ONE port, in ONE process. No wrangler, no second terminal, no dependencies:
//     it starts in a fraction of a second.
//   - serves ./frontend and live-reloads the page when a file changes
//   - /api/* goes to backend/index.js (the Worker), called right here in the same process, with local stand-ins
//     for its bindings (scripts/local-bindings.mjs): DB = SQLite file .data/dev.sqlite (migrations applied on
//     start), MEDIA = the folder .data/media. Delete .data/ to start again from the starter recipes.
//   - every page URL (/recipes, /login …) gets index.html: the app in it draws the page
//   - text files are compressed (brotli/gzip) like on Cloudflare. `npm run lh` runs with --prod: no live
//     reload and cache headers, which is how to run it for a Lighthouse test.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { existsSync, watch } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { openD1, openR2 } from "./scripts/local-bindings.mjs";

const ROOT = resolve(fileURLToPath(new URL("./frontend", import.meta.url)));
const BACKEND = fileURLToPath(new URL("./backend/index.js", import.meta.url));
const DATA = fileURLToPath(new URL("./.data", import.meta.url));
const MIGRATIONS = fileURLToPath(new URL("./db/migrations", import.meta.url));
const PORT = Number(process.env.PORT) || 5173;
const LIVE = !process.argv.includes("--prod");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};
const COMPRESSIBLE = new Set([".html", ".css", ".js", ".mjs", ".json", ".svg", ".txt"]);

const RELOAD = `<script>new EventSource("/__reload").onmessage=()=>location.reload()</script>`;
const clients = new Set();
let timer;
if (LIVE) {
  watch(ROOT, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => clients.forEach((res) => res.write("data: reload\n\n")), 60);
  });
}

// the backend, in this process, with the same binding names as wrangler.jsonc
const worker = existsSync(BACKEND) ? (await import(pathToFileURL(BACKEND).href)).default : null;
const env = worker ? { DB: openD1(join(DATA, "dev.sqlite"), MIGRATIONS), MEDIA: openR2(join(DATA, "media")) } : {};
const ctx = { waitUntil: (p) => Promise.resolve(p).catch(console.error), passThroughOnException() {} };

async function api(req, res) {
  if (!worker) {
    return res
      .writeHead(501, { "content-type": "application/json; charset=utf-8" })
      .end(JSON.stringify({ error: { code: "backend_missing", message: "The backend is not built yet." } }));
  }
  try {
    const body = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(await req.toArray());
    const request = new Request(new URL(req.url, `http://${req.headers.host}`), { method: req.method, headers: req.headers, body });
    const r = await worker.fetch(request, env, ctx);
    const out = {};
    r.headers.forEach((v, k) => {
      if (!["content-encoding", "content-length", "transfer-encoding"].includes(k)) out[k] = v;
    });
    const cookies = r.headers.getSetCookie?.() ?? [];
    if (cookies.length) out["set-cookie"] = cookies;
    res.writeHead(r.status, out).end(Buffer.from(await r.arrayBuffer()));
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "content-type": "application/json; charset=utf-8" }).end(JSON.stringify({ error: { code: "server_error", message: "Server error" } }));
  }
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/__reload") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
      res.write(": ok\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (url.pathname.startsWith("/api/")) return api(req, res);

    let rel = decodeURIComponent(url.pathname);
    // a page URL (no file extension) is the app; a missing file is a real 404
    if (extname(rel) === "") rel = "/index.html";
    const file = normalize(join(ROOT, rel));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) return res.writeHead(403).end("Forbidden");

    try {
      if (!(await stat(file)).isFile()) throw new Error("not a file");
      let data = await readFile(file);
      const ext = extname(file);
      if (ext === ".html" && LIVE) data = Buffer.from(data.toString().replace("</body>", RELOAD + "</body>"));
      const headers = {
        "content-type": TYPES[ext] || "application/octet-stream",
        "cache-control": LIVE ? "no-store" : "public, max-age=0, must-revalidate",
        vary: "accept-encoding",
      };
      if (!LIVE) headers.etag = `"${createHash("sha1").update(data).digest("base64url")}"`;
      if (headers.etag && req.headers["if-none-match"] === headers.etag) return res.writeHead(304, headers).end();
      const accept = req.headers["accept-encoding"] || "";
      if (COMPRESSIBLE.has(ext) && data.length > 800) {
        if (accept.includes("br")) (headers["content-encoding"] = "br"), (data = brotliCompressSync(data));
        else if (accept.includes("gzip")) (headers["content-encoding"] = "gzip"), (data = gzipSync(data));
      }
      res.writeHead(200, headers).end(data);
    } catch {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
    }
  })
  .listen(PORT, () => console.log(`Амтат → http://localhost:${PORT}  (${LIVE ? "dev, live reload" : "prod-like, for Lighthouse"}; API ${worker ? "backend/index.js + .data/" : "not built yet"})`));
