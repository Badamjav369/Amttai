// The frame around every page: side rail (with the profile at its foot) · top bar · the page · footer.
// initAppShell starts what every page shares (once, when the app opens): the top bar's buttons, save hearts,
// cards on touch screens and who is signed in. Only <main> is swapped after that (core/router.js).
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { ART_SPRITE } from "./art.js";
import { sideNav, showSavedLink } from "./side-nav.js";
import { siteHeader, initSiteHeader } from "./site-header.js";
import { siteFooter } from "./site-footer.js";
import { initSaves, initRecipeCards } from "./recipe-card.js";
import { account, onMeChange } from "../core/me.js";
import { signIn } from "./sign-in.js";
import { avatarContent } from "./avatar.js";

export const appShell = (page, path = location.pathname) => html`${ART_SPRITE}
<a class="skip" href="#main">${t("skip")}</a>
<div class="shell">
  ${sideNav(path)}
  <div class="shell__main"><div class="shell__inner">
    ${siteHeader()}
    <main id="main" tabindex="-1">${page}</main>
    ${siteFooter()}
  </div></div>
</div>`;

// what shows who is signed in: the top bar's "Sign in" button goes and "Add recipe" gets its word, the rail's profile icon becomes the photo (or first letter)
function showAccount() {
  showSavedLink();
  document.querySelector("[data-signin]")?.toggleAttribute("hidden", Boolean(account.user));
  document.querySelector(".topbar__add-label")?.toggleAttribute("hidden", !account.user);
  const avatar = document.querySelector(".side-nav__profile");
  avatar.dataset.guest ??= avatar.innerHTML;
  const key = account.user ? `${account.user.photo}|${account.user.name}` : "guest"; // drawn again only when it changed
  if (avatar.dataset.key === key) return;
  avatar.dataset.key = key;
  avatar.innerHTML = account.user ? avatarContent(account.user) : avatar.dataset.guest;
}

export function initAppShell() {
  initSiteHeader();
  initSaves();
  initRecipeCards();
  showAccount();
  onMeChange(showAccount);
  // the profile icon opens the sign-in window for someone who is not signed in
  document.querySelector(".side-nav__profile").addEventListener("click", (e) => {
    if (account.user) return;
    e.preventDefault();
    signIn();
  });
}
