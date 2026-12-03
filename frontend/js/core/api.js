// The one place the frontend talks to the backend. Every call goes through requestJSON, which turns every way a
// request can go wrong into an ApiError with a `code` the page can act on:
//   network (offline) · timeout · http (status ≥ 400, with the server's code and fields) · bad_json
// An AbortError from the caller's own signal is passed through untouched: a cancelled request is not a failure.
import { lang } from "./i18n.js";

export class ApiError extends Error {
  constructor(code, { status = 0, message = code, fields = null, reason = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.fields = fields;
    this.reason = reason; // more about why (e.g. a paid place: "photo", "ratings", "rating")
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
    throw new ApiError(e.code || "http", { status: res.status, message: e.message, fields: e.fields ?? null, reason: e.reason ?? null });
  }
  return body;
}

// a recipe from the server is checked before it is drawn: a broken row is dropped, not shown half-empty
const isRecipe = (r) =>
  r && typeof r.id === "string" && typeof r.title?.mn === "string" && typeof r.title?.en === "string" && Number.isFinite(r.minutes) && Array.isArray(r.cats) && r.cats.length > 0;

// Short-lived cache: the list is small and most pages need it, a recipe is often opened right after the pointer
// hovered its link (the router prefetches). After 30 s, or after any write, the next call asks the server again.
const TTL = 30_000;
const fresh = (hit) => hit && Date.now() - hit.at < TTL;
let list = null;
const details = new Map();
const forget = () => {
  list = null;
  details.clear();
};
export const clearCache = forget; // a different person is looking: what the server said about "you" is not theirs

export function getRecipes() {
  if (!fresh(list)) {
    const hit = { at: Date.now() };
    hit.promise = requestJSON("/api/recipes")
      .then((body) => {
        if (!Array.isArray(body?.recipes)) throw new ApiError("bad_json");
        return body.recipes.filter(isRecipe);
      })
      .catch((err) => {
        if (list === hit) list = null; // the next call tries again
        throw err;
      });
    list = hit;
  }
  return list.promise;
}

export function getRecipe(id, { signal } = {}) {
  if (!fresh(details.get(id))) {
    const hit = { at: Date.now() };
    hit.promise = requestJSON(`/api/recipes/${encodeURIComponent(id)}`, { signal })
      .then((body) => {
        if (!isRecipe(body?.recipe) || !Array.isArray(body.recipe.ingredients) || !Array.isArray(body.recipe.steps)) throw new ApiError("bad_json");
        return body.recipe;
      })
      .catch((err) => {
        if (details.get(id) === hit) details.delete(id);
        throw err;
      });
    details.set(id, hit);
  }
  return details.get(id).promise;
}

// data: the fields of the form (see core/recipe-rules.js); photo: a File or null. Needs a signed-in person.
export async function createRecipe(data, photo, { signal } = {}) {
  const form = new FormData();
  form.set("data", JSON.stringify(data));
  if (photo) form.set("photo", photo);
  const body = await requestJSON("/api/recipes", { method: "POST", body: form, signal, timeout: 60000 });
  forget();
  return body;
}

// the same form as createRecipe, for a recipe you added; the photo stays unless a new one is sent or removePhoto is true
export async function updateRecipe(id, data, photo, { removePhoto = false, signal } = {}) {
  const form = new FormData();
  form.set("data", JSON.stringify(data));
  if (photo) form.set("photo", photo);
  if (removePhoto) form.set("removePhoto", "1");
  const body = await requestJSON(`/api/recipes/${encodeURIComponent(id)}`, { method: "PUT", body: form, signal, timeout: 60000 });
  forget();
  return body;
}

// a review: stars, a few words and a photo of the dish you made (a File), or removePhoto to take yours away
export async function reviewRecipe(id, { stars, comment = "", photo = null, removePhoto = false }) {
  const form = new FormData();
  form.set("stars", String(stars));
  form.set("comment", comment);
  if (photo) form.set("photo", photo);
  if (removePhoto) form.set("removePhoto", "1");
  const body = await requestJSON(`/api/recipes/${encodeURIComponent(id)}/rating`, { method: "PUT", body: form, timeout: 60000 });
  forget();
  return body;
}
// taking your stars back; both answer { rating, ratingCount, myRating }
export async function unrateRecipe(id) {
  const body = await requestJSON(`/api/recipes/${encodeURIComponent(id)}/rating`, { method: "DELETE" });
  forget();
  return body;
}
// reason: spam | offensive | wrong | copied | other
export const reportRecipe = (id, reason, note) => post(`/api/recipes/${encodeURIComponent(id)}/report`, { reason, note });

// paid places: ask for VIP or Онцлох for your recipe → { order, pay: "qpay" | "test", invoice? }; then payOrder:
// test mode pays, QPay is asked whether it is paid → { order } (status pending | paid)
export const orderPlace = (id, plan) => post(`/api/recipes/${encodeURIComponent(id)}/order`, { plan });
export async function payOrder(orderId) {
  const body = await post(`/api/orders/${encodeURIComponent(orderId)}/pay`);
  forget();
  return body;
}

// people (backend/people.js): a public page { person, recipes }, following, the people you follow
export const getPerson = (id) => requestJSON(`/api/people/${encodeURIComponent(id)}`);
// the best cooks (the home page): [{ id, name, photo, lv, best: { id, level } | null, recipeCount, followerCount }]
export const getCooks = async () => (await requestJSON("/api/cooks")).cooks;
export const followPerson = (id) => requestJSON(`/api/follow/${encodeURIComponent(id)}`, { method: "PUT" });
export const unfollowPerson = (id) => requestJSON(`/api/follow/${encodeURIComponent(id)}`, { method: "DELETE" });
export const getFollowing = async () => (await requestJSON("/api/following")).people;

export async function deleteRecipe(id) {
  await requestJSON(`/api/recipes/${encodeURIComponent(id)}`, { method: "DELETE" });
  forget();
}

// ---------- accounts (the cookie travels by itself; see backend/auth.js) ----------
// who is signed in, and what they saved and added: { user, saved: [ids], mine: [ids], googleClientId }
export const getMe = () => requestJSON("/api/me");

const post = (path, data = {}) => requestJSON(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
export const register = (data) => post("/api/auth/register", { ...data, lang });
export const login = (data) => post("/api/auth/login", data);
// the ID token Google sent back, with the nonce this tab made for it (core/google.js)
export const loginWithGoogle = (credential, nonce) => post("/api/auth/google", { credential, nonce });
export const logout = () => post("/api/auth/logout");

// email links (backend/recovery.js)
export const forgotPassword = (email) => post("/api/auth/forgot", { email, lang });
export const resetPassword = (token, password) => post("/api/auth/reset", { token, password });
export const verifyEmail = (token) => post("/api/auth/verify", { token });
export const resendVerification = () => post("/api/auth/resend", { lang });

export const saveRecipe = (id) => requestJSON(`/api/saved/${encodeURIComponent(id)}`, { method: "PUT" });
export const unsaveRecipe = (id) => requestJSON(`/api/saved/${encodeURIComponent(id)}`, { method: "DELETE" });

// your own account (backend/profile.js): each answers with the new `me`
export const updateName = (name) => requestJSON("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
export const changePassword = (current, next) => post("/api/me/password", { current, next });
export function setPhoto(file) {
  const form = new FormData();
  form.set("photo", file);
  return requestJSON("/api/me/photo", { method: "PUT", body: form, timeout: 60000 });
}
// the account goes for good: { current } (the password) or { email } for an account that has none
export const deleteAccount = (proof) => requestJSON("/api/me", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify(proof) });
export const removePhoto = () => requestJSON("/api/me/photo", { method: "DELETE" });
// the cover picture at the top of your profile: same rules as the photo
export function setCover(file) {
  const form = new FormData();
  form.set("cover", file);
  return requestJSON("/api/me/cover", { method: "PUT", body: form, timeout: 60000 });
}
export const removeCover = () => requestJSON("/api/me/cover", { method: "DELETE" });
