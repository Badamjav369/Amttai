// The rail on the left (desktop) that becomes the bottom bar on a phone. The profile sits at its foot.
// "Add recipe" shows only on the phone (on desktop it is in the top bar).
import { t } from "../core/i18n.js";
import { icon } from "./icons.js";
import { brand } from "./site-header.js";

const LINKS = [
  { href: "/", icon: "home", key: "nav.home" },
  { href: "/recipes", icon: "book", key: "nav.recipes" },
  { href: "/recipe/new", icon: "plus", key: "action.add", className: " nav-link--add" },
  { href: "/saved", icon: "heart", key: "nav.saved", count: true },
];

export const sideNav = () => `
<nav class="side-nav" aria-label="${t("nav.label")}">
  ${brand()}
  <div class="side-nav__links">
    ${LINKS.map((l) => `<a class="nav-link${l.className || ""}" href="${l.href}" aria-label="${t(l.key)}" title="${t(l.key)}"${l.href === location.pathname ? ' aria-current="page"' : ""}>${icon(l.icon)}${l.count ? '<span class="badge" data-saved-count hidden>0</span>' : ""}</a>`).join("")}
  </div>
  <a class="avatar side-nav__profile" data-tone="lavender" href="/profile" aria-label="${t("nav.profile")}" title="${t("nav.profile")}">${icon("user")}</a>
</nav>`;
