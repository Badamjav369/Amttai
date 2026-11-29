// The sign-in window: it opens over the page you are on and the page behind it is blurred (css: .dialog--auth).
// Email and password (sign in / sign up in one window; "forgot password" asks for the email only and mails a link),
// then Google's own button below it. Resolves true when the person is
// signed in, false when the window is closed. Native <dialog> + showModal(): focus stays inside, Esc closes.
import { t, lang } from "../core/i18n.js";
import { html } from "../core/html.js";
import { register, login, loginWithGoogle, forgotPassword } from "../core/api.js";
import { account } from "../core/me.js";
import { icon } from "./icons.js";
import { toast } from "./toast.js";

// Google's own "G", in its four colors
const GOOGLE_G = '<svg class="auth__g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

const MAX = { name: 40, email: 254, password: 128 };
const MESSAGE = { required: "err.required", too_short: "auth.err.short", too_long: "err.too_long", invalid: "auth.err.email", taken: "auth.err.taken" };

// Google's script, loaded once, when a window opens and the site has a client id
let google;
const loadGoogle = () =>
  (google ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement("script"), { src: "https://accounts.google.com/gsi/client", async: true });
    script.onload = () => resolve(window.google);
    script.onerror = () => {
      google = null;
      reject(new Error("Google script"));
    };
    document.head.append(script);
  }));
let googleReady = false;
let onCredential = () => {};

let current = null; // the window that is open now: there is only ever one
export function openAuth({ mode = "login" } = {}) {
  current ??= show(mode).finally(() => (current = null));
  return current;
}

function show(startMode) {
  const opener = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.className = "dialog dialog--auth";
  dialog.setAttribute("aria-labelledby", "auth-title");
  dialog.innerHTML = html`
    <div class="dialog__box auth">
      <button class="icon-btn auth__close" type="button" data-close aria-label="${t("action.cancel")}">${icon("close")}</button>
      <h2 class="auth__title sr-only" id="auth-title"></h2>
      <div class="segmented auth__tabs" role="group" data-hide="forgot">
        ${["login", "register"].map((m) => html`<button class="segmented__btn" type="button" data-mode="${m}">${t(`auth.${m}`)}</button>`)}
      </div>
      <form class="auth__form" novalidate>
        <div class="field" data-only="register">
          <label class="field__label" for="auth-name">${t("auth.name")}</label>
          <input class="input" id="auth-name" name="name" autocomplete="name" maxlength="${MAX.name}">
          <p class="field__error" data-error="name" hidden></p>
        </div>
        <div class="field">
          <label class="field__label" for="auth-email">${t("auth.email")}</label>
          <input class="input" id="auth-email" name="email" type="email" autocomplete="email" maxlength="${MAX.email}">
          <p class="field__error" data-error="email" hidden></p>
        </div>
        <div class="field" data-hide="forgot">
          <label class="field__label" for="auth-password">${t("auth.password")}</label>
          <input class="input" id="auth-password" name="password" type="password" maxlength="${MAX.password}">
          <p class="field__error" data-error="password" hidden></p>
        </div>
        <button class="link-btn" type="button" data-only="login" data-mode="forgot">${t("auth.forgot")}</button>
        <button class="link-btn" type="button" data-only="forgot" data-mode="login">${t("auth.back")}</button>
        <p class="field__error" data-error="form" role="alert" hidden></p>
        <button class="btn btn--primary auth__submit" type="submit"></button>
      </form>
      <p class="auth__or" data-or data-hide="forgot" hidden>${t("auth.or")}</p>
      <div class="auth__google" data-google data-hide="forgot" hidden>
        <span class="btn btn--soft auth__gbtn">${t("auth.google")}</span>
        <div class="auth__gmask" data-google-mask></div>
      </div>
    </div>`;
  dialog.querySelector(".auth__gbtn").insertAdjacentHTML("afterbegin", GOOGLE_G);
  document.body.append(dialog);

  const form = dialog.querySelector("form");
  const submit = dialog.querySelector(".auth__submit");
  let mode;
  let busy = false;

  const clearErrors = () => {
    for (const p of dialog.querySelectorAll("[data-error]")) p.hidden = true;
    for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  };
  const showError = (key, text) => {
    const p = dialog.querySelector(`[data-error="${key}"]`);
    p.textContent = text;
    p.hidden = false;
    const input = form.elements.namedItem(key);
    input?.setAttribute("aria-invalid", "true");
  };
  const showProblem = (err, wrong = "auth.err.bad") => {
    busy = false;
    submit.disabled = false;
    submit.removeAttribute("aria-busy");
    if (err.fields) {
      for (const [key, code] of Object.entries(err.fields)) showError(key, t(MESSAGE[code] ?? "err.invalid").replace("{max}", MAX[key]));
      form.querySelector("[aria-invalid]")?.focus();
    } else if (err.status === 429) showError("form", t("auth.err.many"));
    else if (err.status === 401) showError("form", t(wrong));
    else showError("form", t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`));
  };

  // the person is in: the page behind is told (core/me.js → the router draws it again) and the window closes
  const signedIn = (me, done = "auth.done") => {
    account.signedIn(me);
    dialog.close("ok");
    toast(t(done), { icon: "check" });
  };

  const setMode = (next) => {
    mode = next;
    dialog.dataset.mode = next;
    const title = dialog.querySelector("#auth-title");
    title.textContent = t(next === "forgot" ? "auth.forgotTitle" : `auth.${next}`);
    title.classList.toggle("sr-only", next !== "forgot"); // the tabs name the window, except when they are gone
    submit.textContent = t(next === "forgot" ? "auth.forgotSend" : `auth.${next}`);
    form.elements.namedItem("password").autocomplete = next === "login" ? "current-password" : "new-password";
    for (const b of dialog.querySelectorAll(".segmented__btn")) b.setAttribute("aria-pressed", String(b.dataset.mode === next));
    clearErrors();
    drawGoogle();
  };

  // Google draws its own button; it answers with a signed token that the server checks (backend/auth.js)
  async function drawGoogle() {
    const box = dialog.querySelector("[data-google]");
    const id = account.googleClientId;
    if (!id) return;
    try {
      const g = await loadGoogle();
      if (!dialog.isConnected) return;
      if (!googleReady) {
        g.accounts.id.initialize({ client_id: id, callback: (r) => onCredential(r.credential) });
        googleReady = true;
      }
      onCredential = async (credential) => {
        if (busy) return;
        busy = true;
        clearErrors();
        try {
          signedIn(await loginWithGoogle(credential));
        } catch (err) {
          showProblem(err, "auth.err.google");
        }
      };
      box.hidden = false;
      dialog.querySelector("[data-or]").hidden = false;
      // the visible button is the site's own; Google's real button sits over it, invisible, scaled to the same size,
      // so a click still reaches Google (which answers with the signed token)
      const mask = box.querySelector("[data-google-mask]");
      mask.replaceChildren();
      const { offsetWidth: w, offsetHeight: h } = box.querySelector(".auth__gbtn"); // layout size: the window may still be opening (scaled)
      const width = Math.round(Math.min(400, w || 320));
      g.accounts.id.renderButton(mask, { type: "standard", theme: "outline", size: "large", text: "continue_with", width, locale: lang });
      mask.style.transform = `scale(${w / width || 1}, ${h / 40 || 1})`;
    } catch {} // Google could not be reached: the email form still works
  }

  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close]")) return dialog.close("cancel"); // the dark area around it too
    const tab = e.target.closest("[data-mode]");
    if (tab && tab.dataset.mode !== mode) setMode(tab.dataset.mode);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    clearErrors();
    const data = Object.fromEntries(new FormData(form));
    try {
      if (mode === "forgot") {
        await forgotPassword(data.email);
        dialog.close("cancel");
        toast(t("auth.sent"), { icon: "check" });
      } else if (mode === "register") signedIn(await register(data), "auth.registered");
      else signedIn(await login({ email: data.email, password: data.password }));
    } catch (err) {
      showProblem(err);
    }
  });

  setMode(startMode);
  dialog.showModal();
  form.elements.namedItem(mode === "register" ? "name" : "email").focus();

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue === "ok");
      dialog.remove();
      if (opener?.isConnected) opener.focus();
    });
  });
}
