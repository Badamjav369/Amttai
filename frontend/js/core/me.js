// What this browser remembers for its person (there are no accounts yet), in localStorage:
//   saved  the recipes they saved, newest first
//   mine   the recipes they added: id → the secret that lets them delete it
//   name   the name they sign their recipes with
// Another tab that changes these is followed through the `storage` event, so every open page stays in step.
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {} // private mode or full storage: it still works for this page
};

const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());
addEventListener("storage", (e) => {
  if (e.key === "saved" || e.key === "mine") {
    savedIds = read("saved", []);
    notify();
  }
});

let savedIds = read("saved", []);
export const saved = {
  has: (id) => savedIds.includes(id),
  ids: () => [...savedIds],
  get size() {
    return savedIds.length;
  },
  toggle(id) {
    const on = !savedIds.includes(id);
    savedIds = on ? [id, ...savedIds] : savedIds.filter((x) => x !== id);
    write("saved", savedIds);
    notify();
    return on;
  },
  // drop ids whose recipe no longer exists
  keepOnly(existing) {
    const next = savedIds.filter((id) => existing.has(id));
    if (next.length !== savedIds.length) {
      savedIds = next;
      write("saved", savedIds);
      notify();
    }
  },
};

export const mine = {
  all: () => read("mine", {}),
  token: (id) => read("mine", {})[id] ?? null,
  add(id, token) {
    write("mine", { ...read("mine", {}), [id]: token });
    notify();
  },
  remove(id) {
    const { [id]: _gone, ...rest } = read("mine", {});
    write("mine", rest);
    notify();
  },
};

export const myName = {
  get: () => read("name", ""),
  set: (name) => write("name", String(name).trim().slice(0, 40)),
};

// call fn whenever saved or mine change (in this tab or another); returns the function that stops it
export function onMeChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
