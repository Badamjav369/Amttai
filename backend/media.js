// Recipe photos in R2 (private bucket). Upload: the bytes must really be an image (checked by their first bytes, not
// by what the browser says), ≤ 5 MB, stored under a random key. Serving: only keys of that shape, cached for a year
// (a key never gets new content: a new photo is a new key).
import { fail } from "./http.js";

export const MEDIA_PREFIX = "/api/media/";
const KEY = /^media\/[a-z0-9-]{3,80}\/[0-9a-f-]{36}$/;

// what the first bytes say the file is (null: not an image we accept)
export function sniffImage(bytes) {
  const b = new Uint8Array(bytes.slice ? bytes.slice(0, 16) : bytes);
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return "image/avif";
  return null;
}

export const newMediaKey = (recipeId) => `media/${recipeId}/${crypto.randomUUID()}`;

export async function serveMedia(request, env, key) {
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  if (!KEY.test(key)) return fail(404, "not_found", "No such photo");
  if (!env.MEDIA) return fail(503, "media_missing", "Photo storage is not connected");
  const object = await env.MEDIA.get(key);
  if (!object) return fail(404, "not_found", "No such photo");
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  headers.set("x-content-type-options", "nosniff");
  if (request.headers.get("if-none-match") === object.httpEtag) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}
