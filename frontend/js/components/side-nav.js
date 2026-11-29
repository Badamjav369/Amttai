// The rail on the left (desktop) that becomes the bottom bar on a phone. The profile sits at its foot.
// "Add recipe" shows only on the phone (on desktop it is in the top bar).
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { icon } from "./icons.js";
import { brand } from "./site-header.js";
import { account } from "../core/me.js";

const LINKS = [
  { href: "/", icon: "home", key: "nav.home", match: (p) => p === "/" },
  { href: "/recipes", icon: "book", key: "nav.recipes", match: (p) => p === "/recipes" || (p.startsWith("/recipe/") && p !== "/recipe/new") },
  { href: "/recipe/new", icon: "plus", key: "action.add", className: " nav-link--add", add: true, match: (p) => p === "/recipe/new" },
  { href: "/saved", icon: "heart", key: "nav.saved", count: true, signedIn: true, match: (p) => p === "/saved" },
  { href: "/following", icon: "users", key: "nav.following", signedIn: true, match: (p) => p === "/following" || p.startsWith("/people/") },
];

export const sideNav = (path) => html`
<nav class="side-nav" aria-label="${t("nav.label")}">
  ${brand()}
  <div class="side-nav__links">
    ${LINKS.map(
      (l) =>
        html`<a class="nav-link${l.className || ""}" href="${l.href}" aria-label="${t(l.key)}" title="${t(l.key)}"${l.match(path) ? html` aria-current="page"` : ""}${l.signedIn && !account.user ? html` hidden` : ""}${l.add ? html` data-spin` : ""}>${icon(l.icon)}${l.count ? html`<span class="badge" data-saved-count hidden>0</span>` : ""}</a>`,
    )}
  </div>
  <a class="avatar side-nav__profile" data-tone="lavender" href="/profile" aria-label="${t("nav.profile")}" title="${t("nav.profile")}"${path === "/profile" ? html` aria-current="page"` : ""}>${icon("user")}</a>
</nav>`;

// "Saved" and "Following" are for signed-in people only: shown or hidden when someone signs in or out (app-shell.js)
export const showSavedLink = () => {
  for (const l of LINKS.filter((x) => x.signedIn)) document.querySelector(`.side-nav [href="${l.href}"]`)?.toggleAttribute("hidden", !account.user);
};

// The router calls this after every page change: the link of the page on screen is marked, the others are not.
export function markActive(path) {
  const links = document.querySelectorAll(".side-nav .nav-link");
  const on = (el, yes) => (yes ? el.setAttribute("aria-current", "page") : el.removeAttribute("aria-current"));
  LINKS.forEach((l, i) => links[i] && on(links[i], l.match(path)));
  const profile = document.querySelector(".side-nav__profile");
  if (profile) on(profile, path === "/profile");
}
