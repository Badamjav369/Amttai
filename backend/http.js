// Small helpers every route uses: JSON answers and errors in one shape, { error: { code, message, fields? } }.
const JSON_TYPE = "application/json; charset=utf-8";

export const json = (data, status = 200, headers = {}) =>
  new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: { "content-type": JSON_TYPE, "cache-control": "no-store", ...headers },
  });

export const fail = (status, code, message, extra = {}) => json({ error: { code, message, ...extra } }, status);

export const methodNotAllowed = (allow) => new Response(null, { status: 405, headers: { allow: allow.join(", ") } });

// the browser sends one secret per recipe it created; only its SHA-256 is stored
export async function sha256(text) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
