// Profile behavior. The pencil opens the photo and name for editing: one Save sends what changed (photo and name),
// Cancel puts everything back. The password has its own small window. Sign out goes home. The page is for
// signed-in people only: anyone else is sent home. Every change goes to the server (backend/profile.js), which
// answers with the new `me`; core/me.js tells the whole site (the rail's photo too).
import { t } from "../../core/i18n.js";
import { logout, updateName, setPhoto, removePhoto, resendVerification } from "../../core/api.js";
import { account, saved, onMeChange } from "../../core/me.js";
import { navigate } from "../../core/router.js";
import { checkPhoto } from "../../core/recipe-rules.js";
import { avatarContent } from "../../components/avatar.js";
import { toast } from "../../components/toast.js";

const MAX_NAME = 40;
const MESSAGE = { required: "err.required", too_long: "err.too_long", photo_type: "err.photo_type", photo_size: "err.photo_size" };
const message = (code) => t(MESSAGE[code] ?? "err.invalid").replace("{max}", MAX_NAME);
const problem = (err) => t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`);

export function init({ signal }) {
  if (!account.user) return navigate("/", { replace: true });
  const $ = (selector) => document.querySelector(selector);
  const form = $("[data-edit-form]");
  const avatar = $("[data-avatar]");
  const photoInput = $("[data-photo-input]");
  const remove = $("[data-photo-remove]");
  const shown = [...document.querySelectorAll("[data-view]")]; // what is there when not editing

  const showError = (key, text) => {
    const p = $(`[data-error="${key}"]`);
    p.textContent = text ?? "";
    p.hidden = !text;
    form.elements.namedItem(key)?.toggleAttribute("aria-invalid", Boolean(text));
  };

  // ---------- edit: nothing is sent until Save ----------
  let editing = false;
  let staged = null; // a new photo, chosen but not sent
  let stagedURL = null;
  let removed = false; // the photo is to be removed

  const drawAvatar = () => {
    const user = account.user;
    const photo = stagedURL ?? (removed ? null : user.photo);
    avatar.innerHTML = avatarContent({ ...user, photo });
    remove.hidden = !photo;
  };
  const dropStaged = () => {
    if (stagedURL) URL.revokeObjectURL(stagedURL);
    staged = stagedURL = null;
  };
  const setEditing = (on) => {
    editing = on;
    for (const el of shown) el.hidden = on;
    form.hidden = !on;
    showError("name", null);
    showError("photo", null);
    dropStaged();
    removed = false;
    drawAvatar();
    if (on) {
      form.elements.name.value = account.user.name;
      form.elements.name.focus();
    }
  };

  $("[data-edit]").addEventListener("click", () => setEditing(true));
  $("[data-edit-cancel]").addEventListener("click", () => setEditing(false));
  form.addEventListener("keydown", (e) => e.key === "Escape" && setEditing(false));

  $("[data-photo-pick]").addEventListener("click", () => photoInput.click());
  photoInput.addEventListener("change", () => {
    const file = photoInput.files[0];
    photoInput.value = "";
    showError("photo", null);
    if (!file) return;
    const code = checkPhoto(file);
    if (code) return showError("photo", message(code));
    dropStaged();
    staged = file;
    stagedURL = URL.createObjectURL(file);
    removed = false;
    drawAvatar();
  });
  remove.addEventListener("click", () => {
    dropStaged();
    removed = true;
    drawAvatar();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    showError("name", null);
    showError("photo", null);
    if (!name) return showError("name", message("required"));
    if ([...name].length > MAX_NAME) return showError("name", message("too_long"));
    const button = e.submitter;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    let step = "name";
    try {
      const user = account.user;
      let changed = false;
      if (name !== user.name) {
        account.update(await updateName(name));
        changed = true;
      }
      step = "photo";
      if (staged) {
        account.update(await setPhoto(staged));
        changed = true;
      } else if (removed && user.photo) {
        account.update(await removePhoto());
        changed = true;
      }
      setEditing(false);
      if (changed) toast(t("profile.saved"), { icon: "check" });
    } catch (err) {
      const key = err.fields?.name ? "name" : err.fields?.photo ? "photo" : step === "name" ? "name" : "photo";
      showError(key, err.fields?.[key] ? message(err.fields[key]) : problem(err));
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  });

  // ---------- the password: its own small window ----------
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

  // ---------- what the page shows follows the account ----------
  const total = $("[data-saved-total]");
  const stop = onMeChange(() => {
    const user = account.user;
    if (!user) return;
    $("[data-name]").textContent = user.name;
    $("[data-unverified]")?.toggleAttribute("hidden", user.verified);
    total.textContent = saved.size;
    if (!editing) drawAvatar();
  });
  signal.addEventListener("abort", () => {
    stop();
    dropStaged();
  });
}
