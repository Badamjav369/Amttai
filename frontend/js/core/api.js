// The one place the frontend talks to the backend. Every call goes through requestJSON, which turns every way a
// request can go wrong into an ApiError with a `code` the page can act on:
//   network (offline) · timeout · http (status ≥ 400, with the server's code and fields) · bad_json
// An AbortError from the caller's own signal is passed through untouched: a cancelled request is not a failure.
export class ApiError extends Error {
  constructor(code, { status = 0, message = code, fields = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

export async function requestJSON(path, { signal, timeout = 12000, ...init } = {}) {
  const timer = AbortSignal.timeout(timeout);
  let res;
  try {
    res = await fetch(path, { ...init, signal: signal ? AbortSignal.any([signal, timer]) : timer });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError(timer.aborted ? "timeout" : "network");
  }
  if (res.status === 204) return null;
  let body = null;
  try {
    body = await res.json();
  } catch {
    if (res.ok) throw new ApiError("bad_json", { status: res.status });
  }
  if (!res.ok) {
    const e = body?.error ?? {};
    throw new ApiError(e.code || "http", { status: res.status, message: e.message, fields: e.fields ?? null });
  }
  return body;
}

// a recipe from the server is checked before it is drawn: a broken row is dropped, not shown half-empty
const isRecipe = (r) =>
  r && typeof r.id === "string" && typeof r.title?.mn === "string" && typeof r.title?.en === "string" && Number.isFinite(r.minutes) && Array.isArray(r.cats) && r.cats.length > 0;

// The list is small and every page needs it, so it is fetched once per page load and shared.
let list = null;
export function getRecipes() {
  list ??= requestJSON("/api/recipes")
    .then((body) => {
      if (!Array.isArray(body?.recipes)) throw new ApiError("bad_json");
      return body.recipes.filter(isRecipe);
    })
    .catch((err) => {
      list = null; // the next call tries again
      throw err;
    });
  return list;
}

export async function getRecipe(id, { signal } = {}) {
  const body = await requestJSON(`/api/recipes/${encodeURIComponent(id)}`, { signal });
  if (!isRecipe(body?.recipe) || !Array.isArray(body.recipe.ingredients) || !Array.isArray(body.recipe.steps)) throw new ApiError("bad_json");
  return body.recipe;
}

// data: the fields of the form (see core/recipe-rules.js); photo: a File or null
export async function createRecipe(data, photo, { signal } = {}) {
  const form = new FormData();
  form.set("data", JSON.stringify(data));
  if (photo) form.set("photo", photo);
  const body = await requestJSON("/api/recipes", { method: "POST", body: form, signal, timeout: 60000 });
  list = null;
  return body;
}

export async function deleteRecipe(id, ownerToken) {
  await requestJSON(`/api/recipes/${encodeURIComponent(id)}`, { method: "DELETE", headers: { "x-owner-token": ownerToken } });
  list = null;
}
