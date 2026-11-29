// Reset behavior: checks the two passwords, sends them with the token from the link, and signs this browser in.
// A link that is wrong, used or old shows a message and a way to ask for a new one (the sign-in window, "forgot" mode).
import { t } from "../../core/i18n.js";
import { resetPassword } from "../../core/api.js";
import { account } from "../../core/me.js";
import { navigate } from "../../core/router.js";
import { toast } from "../../components/toast.js";
import { signIn } from "../../components/sign-in.js";

const MESSAGE = { required: "err.required", too_short: "auth.err.short", too_long: "err.too_long" };

export function init() {
  const form = document.querySelector(".reset form");
  const again = form.querySelector("[data-again]");
  const submit = form.querySelector("[type=submit]");
  const token = new URLSearchParams(location.search).get("token") ?? "";

  const showError = (key, text) => {
    const p = form.querySelector(`[data-error="${key}"]`);
    p.textContent = text ?? "";
    p.hidden = !text;
    form.elements.namedItem(key)?.toggleAttribute("aria-invalid", Boolean(text));
  };

  again.addEventListener("click", () => signIn({ mode: "forgot" }));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { next, repeat } = form.elements;
    for (const key of ["next", "repeat", "form"]) showError(key, null);
    again.hidden = true;
    if (next.value.length < 8) return showError("next", t("auth.err.short"));
    if (repeat.value !== next.value) return showError("repeat", t("profile.err.match"));
    submit.disabled = true;
    submit.setAttribute("aria-busy", "true");
    try {
      account.signedIn(await resetPassword(token, next.value));
      await navigate("/", { replace: true });
      toast(t("profile.passwordDone"), { icon: "check" });
    } catch (err) {
      submit.disabled = false;
      submit.removeAttribute("aria-busy");
      if (err.code === "bad_link") {
        showError("form", t("reset.bad"));
        again.hidden = false;
      } else if (err.fields?.password) showError("next", t(MESSAGE[err.fields.password] ?? "err.invalid").replace("{max}", 128));
      else showError("form", t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`));
    }
  });
  form.elements.next.focus();
}
