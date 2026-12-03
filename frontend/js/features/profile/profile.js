// Profile behavior. Edit opens the edit window (components/profile-dialog.js: photo, cover, name). The password has
// its own small window. Sign out goes home. The page is for signed-in people only: anyone else is sent home. Every change goes to the server (backend/profile.js), which
// answers with the new `me`; core/me.js tells the whole site (the rail's photo too).
import { t } from "../../core/i18n.js";
import { logout, resendVerification } from "../../core/api.js";
import { account, saved, onMeChange } from "../../core/me.js";
import { navigate } from "../../core/router.js";
import { avatarContent } from "../../components/avatar.js";
import { toast } from "../../components/toast.js";
import { celebrate } from "../../components/achievement-win.js";
import { countUp } from "../../components/profile-hero.js";
import { ACHIEVEMENTS, takeFresh } from "../../core/achievements.js";

export function init({ signal }) {
  if (!account.user) return navigate("/", { replace: true });
  const $ = (selector) => document.querySelector(selector);
  const avatar = $("[data-avatar]");
  const coverBox = $("[data-cover]");

  // the two pictures follow the account (after the edit window saves)
  const drawCover = (src) => {
    let img = coverBox.querySelector("[data-cover-img]");
    if (!src) return img?.remove();
    if (!img) {
      img = Object.assign(document.createElement("img"), { className: "player__cover-img", alt: "", decoding: "async" });
      img.dataset.coverImg = "";
      coverBox.prepend(img);
    }
    if (img.getAttribute("src") !== src) img.src = src;
  };
  const drawPictures = () => {
    avatar.innerHTML = avatarContent(account.user);
    drawCover(account.user.cover || coverBox.dataset.auto);
  };

  // ---------- edit: the photo, the cover and the name, in their own window ----------
  $("[data-edit]").addEventListener("click", async () => (await import("../../components/profile-dialog.js")).openProfileDialog({ autoCover: coverBox.dataset.auto }));

  $("[data-password-open]").addEventListener("click", async () => (await import("../../components/password-dialog.js")).openPasswordDialog());

  // ---------- email not confirmed yet: ask for the link again ----------
  $("[data-resend]")?.addEventListener("click", async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await resendVerification();
      toast(t("profile.sent"), { icon: "check" });
    } catch (err) {
      toast(t(err.status === 429 ? "auth.err.many" : "problem.server"), { icon: "alert", muted: true });
    } finally {
      button.disabled = false;
    }
  });

  // ---------- delete the account: its own small window ----------
  $("[data-delete-account]").addEventListener("click", async () => (await import("../../components/delete-account-dialog.js")).openDeleteAccountDialog());

  // ---------- sign out ----------
  $("[data-logout]").addEventListener("click", async (e) => {
    e.currentTarget.disabled = true;
    try {
      await logout();
      navigate("/", { replace: true }); // straight home, then the account changes (the page below it is already gone)
      account.signedOut();
    } catch {
      e.currentTarget.disabled = false;
      toast(t("problem.server"), { icon: "alert", muted: true });
    }
  });

  countUp();

  // ---------- achievements earned since the last visit (a follower, a rating) get their moment here ----------
  const levels = Object.fromEntries(($("[data-levels]")?.dataset.levels ?? "").split(" ").filter(Boolean).map((pair) => pair.split(":")));
  celebrate(takeFresh(account.user.id, ACHIEVEMENTS.map((a) => ({ ...a, level: Number(levels[a.id] ?? 0) }))));

  // ---------- what the page shows follows the account ----------
  const total = $("[data-saved-total]");
  const stop = onMeChange(() => {
    const user = account.user;
    if (!user) return;
    $("[data-name]").textContent = user.name;
    $("[data-unverified]")?.toggleAttribute("hidden", user.verified);
    total.textContent = saved.size;
    drawPictures();
  });
  signal.addEventListener("abort", stop);
}
