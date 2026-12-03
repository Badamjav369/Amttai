// The "edit profile" window (like a social site's): the photo, the cover and the name, each in its own row with room
// to see them. A new picture is cropped first (components/crop-dialog.js: round for the photo, wide for the cover) and
// shown here; nothing is sent until Save, which sends what changed (name, photo, cover) and closes. The profile page
// behind it does not move while you edit. Native <dialog> (focus is trapped, Esc and a tap outside close it).
//   await openProfileDialog({ autoCover })   autoCover: what the cover shows when there is none of their own
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { updateName, setPhoto, removePhoto, setCover, removeCover } from "../core/api.js";
import { account } from "../core/me.js";
import { PHOTO_TYPES, checkPhoto } from "../core/recipe-rules.js";
import { avatarContent } from "./avatar.js";
import { icon } from "./icons.js";
import { toast } from "./toast.js";

const MAX_NAME = 40;
const IMAGES = "image/jpeg,image/png,image/webp,image/avif";
const MESSAGE = { required: "err.required", too_long: "err.too_long", photo_type: "err.photo_type", photo_size: "err.photo_size" };
const message = (code) => t(MESSAGE[code] ?? "err.invalid").replace("{max}", MAX_NAME);
const problem = (err) => t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`);
// per picture: how it is cropped, how it is sent
const KINDS = {
  photo: { title: "profile.photo", remove: "form.photoRemove", crop: { shape: "round", width: 600 }, put: setPhoto, drop: removePhoto },
  cover: { title: "profile.coverTitle", remove: "profile.coverRemove", crop: { shape: "cover", width: 1500 }, put: setCover, drop: removeCover },
};

const part = (kind, preview) => html`<section class="edit-part" aria-labelledby="edit-${kind}-title">
  <div class="edit-part__head">
    <h3 class="edit-part__title" id="edit-${kind}-title">${t(KINDS[kind].title)}</h3>
    <button class="btn btn--soft btn--small" type="button" data-pick="${kind}">${icon("image")}${t("profile.change")}</button>
    <button class="icon-btn" type="button" data-remove="${kind}" aria-label="${t(KINDS[kind].remove)}" title="${t(KINDS[kind].remove)}">${icon("trash")}</button>
    <input type="file" hidden data-input="${kind}" accept="${IMAGES}">
  </div>
  ${preview}
  <p class="field__error" data-error="${kind}" role="alert" hidden></p>
</section>`;

export function openProfileDialog({ autoCover = "" } = {}) {
  const opener = document.activeElement;
  const user = account.user;
  const dialog = document.createElement("dialog");
  dialog.className = "dialog dialog--profile";
  dialog.setAttribute("aria-labelledby", "edit-title");
  dialog.innerHTML = html`
    <form class="dialog__box edit" novalidate>
      <div class="edit__top">
        <h2 class="dialog__title" id="edit-title">${t("profile.editTitle")}</h2>
        <button class="icon-btn" type="button" data-close aria-label="${t("action.cancel")}" title="${t("action.cancel")}">${icon("close")}</button>
      </div>
      ${part("photo", html`<div class="edit-part__photo" data-tone="lavender"><span class="edit__face" data-preview="photo"></span></div>`)}
      ${part("cover", html`<div class="edit-part__cover" data-tone="lavender" data-preview="cover"></div>`)}
      <section class="edit-part">
        <label class="edit-part__title" for="edit-name">${t("auth.name")}</label>
        <input class="input" id="edit-name" name="name" value="${user.name}" maxlength="${MAX_NAME}" autocomplete="name">
        <p class="field__error" data-error="name" hidden></p>
      </section>
      <div class="dialog__actions">
        <button class="btn btn--soft" type="button" data-close>${t("action.cancel")}</button>
        <button class="btn btn--primary" type="submit">${icon("check")}${t("action.save")}</button>
      </div>
    </form>`;
  document.body.append(dialog);

  const $ = (selector) => dialog.querySelector(selector);
  const form = $("form");
  const submit = $("[type=submit]");
  // per picture: a new file (cropped, not sent yet) and its preview URL, or "remove it"
  const state = { photo: { file: null, url: null, removed: false }, cover: { file: null, url: null, removed: false } };
  const showing = (kind) => state[kind].url ?? (state[kind].removed ? null : user[kind]);

  const showError = (key, text) => {
    const p = $(`[data-error="${key}"]`);
    p.textContent = text ?? "";
    p.hidden = !text;
    form.elements.namedItem(key)?.toggleAttribute("aria-invalid", Boolean(text));
  };
  const draw = () => {
    $('[data-preview="photo"]').innerHTML = avatarContent({ ...user, name: form.elements.name.value.trim() || user.name, photo: showing("photo") });
    const cover = showing("cover") ?? autoCover;
    const box = $('[data-preview="cover"]');
    if ((box.querySelector("img")?.getAttribute("src") ?? "") !== cover) box.innerHTML = cover ? html`<img src="${cover}" alt="">` : "";
    for (const kind of ["photo", "cover"]) $(`[data-remove="${kind}"]`).hidden = !showing(kind);
  };
  const forget = (kind) => {
    if (state[kind].url) URL.revokeObjectURL(state[kind].url);
    state[kind].file = state[kind].url = null;
  };

  for (const kind of ["photo", "cover"]) {
    const input = $(`[data-input="${kind}"]`);
    $(`[data-pick="${kind}"]`).addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      let file = input.files[0];
      input.value = "";
      showError(kind, null);
      if (!file) return;
      if (PHOTO_TYPES.includes(file.type)) {
        submit.disabled = true; // until the cropped picture is ready
        try {
          const { cropPhoto } = await import("./crop-dialog.js");
          file = await cropPhoto(file, KINDS[kind].crop);
        } finally {
          submit.disabled = false;
        }
        if (!file) return; // cancelled
      }
      const code = checkPhoto(file);
      if (code) return showError(kind, message(code));
      forget(kind);
      Object.assign(state[kind], { file, url: URL.createObjectURL(file), removed: false });
      draw();
    });
    $(`[data-remove="${kind}"]`).addEventListener("click", () => {
      forget(kind);
      state[kind].removed = true;
      draw();
    });
  }
  form.elements.name.addEventListener("input", () => !showing("photo") && draw()); // the first letter follows the name

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) dialog.close("cancel"); // the dark area around it too
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    for (const key of ["name", "photo", "cover"]) showError(key, null);
    if (!name) return showError("name", message("required"));
    if ([...name].length > MAX_NAME) return showError("name", message("too_long"));
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    let step = "name";
    try {
      let changed = false;
      if (name !== account.user.name) {
        account.update(await updateName(name));
        changed = true;
      }
      for (const kind of ["photo", "cover"]) {
        step = kind;
        const { file, removed } = state[kind];
        if (file) account.update(await KINDS[kind].put(file));
        else if (removed && account.user[kind]) account.update(await KINDS[kind].drop());
        else continue;
        changed = true;
      }
      dialog.close("ok");
      if (changed) toast(t("profile.saved"), { icon: "check" });
    } catch (err) {
      const key = ["name", "photo", "cover"].find((k) => err.fields?.[k]) ?? step;
      showError(key, err.fields?.[key] ? message(err.fields[key]) : problem(err));
      submit.disabled = false;
      submit.removeAttribute("aria-busy");
    }
  });

  draw();
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      for (const kind of ["photo", "cover"]) forget(kind);
      dialog.remove();
      if (opener?.isConnected) opener.focus();
      resolve(dialog.returnValue);
    });
  });
}
