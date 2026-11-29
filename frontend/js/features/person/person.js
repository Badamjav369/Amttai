// A person's page: the Follow button. It changes at once (and the follower count with it) and tells the server; a
// guest is asked to sign in first. Following is kept in core/me.js, so every open page and tab stays in step.
import { t } from "../../core/i18n.js";
import { account, following, onMeChange } from "../../core/me.js";
import { signIn } from "../../components/sign-in.js";
import { toast } from "../../components/toast.js";

export function init({ data, signal }) {
  const { person } = data;
  const button = document.querySelector("[data-follow]");
  if (!button) return; // your own page
  const label = button.querySelector("[data-follow-label]");
  const count = document.querySelector("[data-followers]");
  const others = person.followerCount - (person.following ? 1 : 0); // followers besides you

  const draw = () => {
    const on = following.has(person.id);
    button.setAttribute("aria-pressed", String(on));
    button.classList.toggle("btn--soft", on);
    button.classList.toggle("btn--accent", !on);
    label.textContent = t(on ? "person.following" : "person.follow");
    count.textContent = others + (on ? 1 : 0);
  };
  button.addEventListener("click", () => {
    if (!account.user) return signIn();
    following.toggle(person.id, () => toast(t("save.failed"), { icon: "alert", muted: true }));
  });
  draw();
  signal.addEventListener("abort", onMeChange(draw));
}
