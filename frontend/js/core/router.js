// The router: the shell (side rail, top bar, footer) is drawn once; every other page is only <main> swapped.
//   · links and GET forms inside the site are taken over (new tab, modifier keys, downloads, other sites: left alone)
//   · a page = a view (js/views/, returns markup + data) and a feature (js/features/, behavior)
//   · feature.init({ params, data, signal }) starts the page; `signal` aborts when the person leaves it, so
//     anything outside <main> (window listeners, timers, subscriptions, observers) is undone with it
//   · the language switch is not a route: it saves the choice and reloads the page (core/i18n.js)
import { appShell, initAppShell } from "../components/app-shell.js";
import { markActive } from "../components/side-nav.js";
import { getRecipes, getRecipe } from "./api.js";
import { loadMe, onAccountChange } from "./me.js";
import { loadPodium } from "./podium.js";

const js = (name) => `/js/${name}.js`;

// [path pattern, view, feature, extra modules to preload]. ":id" matches one part of the address.
const ROUTES = [
  ["/", "home", "home/home", ["components/section-head", "components/search-bar", "components/category-card", "data/categories"]],
  ["/recipes", "recipes", "recipes/recipes", ["components/search-bar", "components/category-card", "data/categories"]],
  ["/recipe/new", "recipe-new", "recipe-new/recipe-new", ["core/recipe-rules", "data/categories", "components/dialog"]],
  ["/recipe/:id/edit", "recipe-new", "recipe-new/recipe-new", ["core/recipe-rules", "data/categories", "components/dialog"]],
  ["/recipe/:id", "recipe", "recipe/recipe", ["core/format", "components/section-head", "components/dialog"]],
  ["/saved", "saved", "saved/saved", ["components/section-head"]],
  ["/people/:id", "person", "person/person", ["components/section-head"]],
  ["/following", "following", "following/following", []],
  ["/profile", "profile", "profile/profile", ["components/section-head"]],
  ["/verify", "verify", null, []],
  ["/auth/google", "google", null, []],
  ["/reset", "reset", "reset/reset", ["components/sign-in"]],
];

const clean = (path) => path.replace(/\/+$/, "") || "/";
const here = () => location.pathname + location.search + location.hash;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export function resolve(rawPath) {
  const path = clean(rawPath);
  for (const [pattern, view, feature, deps] of ROUTES) {
    const want = pattern.split("/");
    const got = path.split("/");
    if (want.length !== got.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < want.length && ok; i++) {
      if (want[i].startsWith(":")) params[want[i].slice(1)] = decodeURIComponent(got[i]);
      else ok = want[i] === got[i];
    }
    if (ok) return { path, view, feature, deps, params };
  }
  return { path, view: "not-found", feature: null, deps: [], params: {} };
}

// modules (and the page's data) start downloading before they are asked for
function preload(route, { data = false } = {}) {
  const names = new Set([`views/${route.view}`, route.feature && `features/${route.feature}`, ...route.deps].filter(Boolean));
  const hrefs =
    data && route.view === "person"
      ? [["fetch", `/api/people/${encodeURIComponent(route.params.id)}`]]
      : data && !["not-found", "recipe-new", "following"].includes(route.view)
        ? [["fetch", "/api/recipes"], route.params.id && ["fetch", `/api/recipes/${encodeURIComponent(route.params.id)}`]]
        : [];
  for (const name of names) addLink("modulepreload", js(name));
  for (const item of hrefs.filter(Boolean)) addLink("preload", item[1], { as: item[0], crossOrigin: "anonymous" });
}
function addLink(rel, href, extra) {
  if (document.head.querySelector(`link[rel="${rel}"][href="${href}"]`)) return;
  const link = document.createElement("link");
  Object.assign(link, { rel, href }, extra);
  document.head.append(link);
}

// who is signed in is asked once, when the app opens: pages draw hearts and buttons from it
let ready = Promise.resolve();

// the view's markup and data, and the feature module, ready to be drawn
async function build(route) {
  // the top 3 cooks are known before any photo frame is drawn (core/podium.js; fetched again after a minute)
  const [pageModule] = await Promise.all([import(js(`views/${route.view}`)), ready, loadPodium()]);
  let page;
  let feature = route.feature;
  try {
    page = await pageModule.view(route.params);
  } catch (err) {
    if (err?.status !== 404) console.error(err);
    feature = null;
    // a recipe that does not exist is a "not found" page; anything else (offline, server down) offers a retry
    page = err?.status === 404 ? await (await import(js("views/not-found"))).view() : (await import(js("views/problem"))).view(err);
  }
  const init = feature ? (await import(js(`features/${feature}`))).init : null;
  return { page, init };
}

let token = 0; // the newest navigation wins; an older one that finishes late is dropped
let page = null; // { controller } of the page on screen
let shown = null; // path + search of the page on screen

async function render({ first = false, scroll = 0 } = {}) {
  const id = ++token;
  const route = resolve(location.pathname);
  const key = route.path + location.search;
  if (first) preload(route, { data: true });
  const main = first ? null : document.getElementById("main");
  main?.classList.add("is-out");
  main?.setAttribute("aria-busy", "true");

  let built;
  try {
    [built] = await Promise.all([build(route), main && !reduced() ? sleep(110) : null]);
  } catch (err) {
    console.error(err);
    if (id !== token) return;
    (main ?? document.getElementById("app")).textContent = "Something went wrong. Please reload. / Алдаа гарлаа. Хуудсаа дахин ачаална уу.";
    main?.classList.remove("is-out");
    return;
  }
  if (id !== token) return;

  // leave the old page: its listeners and timers stop, and an open dialog goes with it
  page?.controller.abort();
  for (const d of document.querySelectorAll("dialog[open]")) d.close("cancel");
  const controller = new AbortController();
  page = { controller };
  shown = key;

  document.title = built.page.title;
  document.querySelector('meta[name="description"]').content = built.page.description;
  if (first) {
    document.getElementById("app").innerHTML = appShell(built.page.html, route.path);
    initAppShell();
  } else {
    main.innerHTML = built.page.html;
    markActive(route.path);
    main.removeAttribute("aria-busy");
    main.classList.remove("is-out");
    if (!reduced()) {
      main.classList.add("is-in");
      setTimeout(() => main.classList.remove("is-in"), 400);
    }
  }
  try {
    built.init?.({ params: route.params, data: built.page.data, signal: controller.signal });
  } catch (err) {
    console.error(err);
  }

  // the page is drawn after load: an address like /#popular is scrolled to by hand, anything else starts at the top
  // (or where the person was, when going back)
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target) target.scrollIntoView();
  else if (!first) scrollTo({ top: scroll, left: 0, behavior: "instant" });
  if (!first) document.getElementById("main").focus({ preventScroll: true });
}

// go to another page of the site; resolves when it is on screen
export function navigate(to, { replace = false } = {}) {
  const url = new URL(to, location.href);
  const target = url.pathname + url.search + url.hash;
  saveScroll();
  if (replace || target === here()) history.replaceState({ y: 0, site: history.state?.site }, "", target);
  else history.pushState({ y: 0, site: true }, "", target);
  return render();
}

// where the page is scrolled to is kept in the history entry, so going back returns there
let scrollTimer;
function saveScroll() {
  clearTimeout(scrollTimer);
  history.replaceState({ ...history.state, y: scrollY }, "");
}

const inSite = (url) => url.origin === location.origin && !url.pathname.startsWith("/api/");

function onClick(e) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  // a back button returns to the page before, or to the place it names when the person came from outside
  const back = e.target.closest?.("[data-back]");
  if (back) return history.state?.site ? history.back() : void navigate(back.dataset.back);
  const a = e.target.closest?.("a[href]");
  if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
  const url = new URL(a.href, location.href);
  if (!inSite(url)) return;
  // a link to a place on this same page (#id) is the browser's own job
  if (url.hash && url.pathname === location.pathname && url.search === location.search) return;
  e.preventDefault();
  navigate(url.pathname + url.search + url.hash);
}

// a GET form of the site (the search field on the home page) opens the page its address points to
function onSubmit(e) {
  const form = e.target;
  if (e.defaultPrevented || form.method !== "get") return;
  const url = new URL(form.action, location.href);
  if (!inSite(url)) return;
  e.preventDefault();
  const query = new URLSearchParams([...new FormData(form)].filter(([, v]) => typeof v === "string"));
  navigate(url.pathname + (query.size ? `?${query}` : ""));
}

// the pointer over a link (or a finger on it) loads the page's modules and data ahead of the click
const warm = new Set();
function onHover(e) {
  const a = e.target.closest?.("a[href]");
  if (!a || (a.target && a.target !== "_self")) return;
  const url = new URL(a.href, location.href);
  if (!inSite(url) || warm.has(url.pathname)) return;
  warm.add(url.pathname);
  const route = resolve(url.pathname);
  preload(route);
  if (route.view === "recipe") getRecipe(route.params.id).catch(() => {});
  if (["home", "recipes", "saved", "profile", "recipe"].includes(route.view)) getRecipes().catch(() => {});
  setTimeout(() => warm.delete(url.pathname), 20_000);
}

export function start() {
  ready = loadMe();
  history.scrollRestoration = "manual";
  document.addEventListener("click", onClick);
  document.addEventListener("submit", onSubmit);
  document.addEventListener("pointerover", onHover, { passive: true });
  document.addEventListener("focusin", onHover);
  addEventListener("scroll", () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(saveScroll, 150);
  }, { passive: true });
  addEventListener("popstate", () => {
    // only the #hash changed: the browser has already scrolled there
    if (clean(location.pathname) + location.search === shown) return;
    render({ scroll: history.state?.y ?? 0 });
  });
  // signing in or out draws the page again: its buttons (save, delete, add) depend on who is there
  ready.then(() => onAccountChange(() => shown && render({ scroll: scrollY })));
  return render({ first: true }).catch((err) => {
    console.error(err);
    document.getElementById("app").textContent = "Something went wrong. Please reload. / Алдаа гарлаа. Хуудсаа дахин ачаална уу.";
  });
}
