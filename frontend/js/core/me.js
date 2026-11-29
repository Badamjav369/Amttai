// Who is using the site, and what is theirs. The server is the truth (backend/auth.js); this keeps one copy in
// memory so pages can ask without waiting:
//   account  the signed-in person (or null) and the Google client id the page may use
//   saved    the recipes they saved, newest first (saving needs an account)
//   mine     the recipes they added
//   following the people they follow, newest first
// Signing in or out, or saving, in another tab is followed through a BroadcastChannel, so every open page stays in
// step. onMeChange fires on every change; onAccountChange only when the person changes (signed in, signed out).
import { getMe, saveRecipe, unsaveRecipe, followPerson, unfollowPerson, clearCache } from "./api.js";

const GUEST = { user: null, saved: [], mine: [], following: [], googleClientId: null };
let state = GUEST;

const listeners = new Set();
const accountListeners = new Set();
const channel = "BroadcastChannel" in globalThis ? new BroadcastChannel("cookjor-me") : null;

function set(next, { announce = false } = {}) {
  const other = next.user?.id !== state.user?.id;
  state = next;
  if (other) clearCache();
  listeners.forEach((fn) => fn());
  if (other) accountListeners.forEach((fn) => fn());
  if (announce) channel?.postMessage("change");
}

// ask the server who this is (a failed request keeps what is known)
export async function loadMe() {
  try {
    set(await getMe());
  } catch {}
}
channel?.addEventListener("message", loadMe);

export const account = {
  get user() {
    return state.user;
  },
  get googleClientId() {
    return state.googleClientId;
  },
  signedIn: (me) => set(me, { announce: true }),
  update: (me) => set(me, { announce: true }), // the same person, changed (name, photo)
  signedOut: () => set({ ...GUEST, googleClientId: state.googleClientId }, { announce: true }),
};

export const saved = {
  has: (id) => state.saved.includes(id),
  ids: () => [...state.saved],
  get size() {
    return state.saved.length;
  },
  // Shows the change at once and tells the server; if the server refuses, the change is undone and onFail runs.
  toggle(id, onFail = () => {}) {
    const on = !state.saved.includes(id);
    const apply = (to) => set({ ...state, saved: to ? [id, ...state.saved.filter((x) => x !== id)] : state.saved.filter((x) => x !== id) });
    apply(on);
    (on ? saveRecipe(id) : unsaveRecipe(id)).then(
      () => channel?.postMessage("change"),
      (err) => {
        apply(!on);
        onFail();
        if (err.status === 401) loadMe(); // the session ended
      },
    );
    return on;
  },
  // a recipe that was deleted leaves the list (the server already dropped it)
  drop: (id) => set({ ...state, saved: state.saved.filter((x) => x !== id) }),
};

export const following = {
  has: (id) => state.following.includes(id),
  ids: () => [...state.following],
  get size() {
    return state.following.length;
  },
  // like saved.toggle: shown at once, undone (and onFail runs) when the server refuses
  toggle(id, onFail = () => {}) {
    const on = !state.following.includes(id);
    const apply = (to) => set({ ...state, following: to ? [id, ...state.following.filter((x) => x !== id)] : state.following.filter((x) => x !== id) });
    apply(on);
    (on ? followPerson(id) : unfollowPerson(id)).then(
      () => channel?.postMessage("change"),
      (err) => {
        apply(!on);
        onFail();
        if (err.status === 401) loadMe();
      },
    );
    return on;
  },
};

export const mine = {
  has: (id) => state.mine.includes(id),
  ids: () => [...state.mine],
  add: (id) => set({ ...state, mine: [id, ...state.mine] }),
  remove: (id) => set({ ...state, mine: state.mine.filter((x) => x !== id) }),
};

// call fn whenever anything above changes (in this tab or another); returns the function that stops it
export function onMeChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function onAccountChange(fn) {
  accountListeners.add(fn);
  return () => accountListeners.delete(fn);
}
