// The Follow button (a person's page, the author on a recipe page). It changes at once and tells the server;
// a guest is asked to sign in first. Following is kept in core/me.js, so every open page and tab stays in step.
//   followButton(personId, { small })            the markup (small: a round icon button, for a list of people)
//   wireFollow(button, personId, signal, onDraw)  makes it work; onDraw(on) runs after every change
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { account, following, onMeChange } from "../core/me.js";
import { icon } from "./icons.js";
import { signIn } from "./sign-in.js";
import { toast } from "./toast.js";

export const followButton = (id, { small = false } = {}) => {
  const on = following.has(id);
  return small
    ? html`<button class="icon-btn follow-mini ${on ? "btn--soft" : "btn--accent"}" type="button" data-follow="${id}" aria-pressed="${on}">${icon("users")}<span class="sr-only" data-follow-label>${t(on ? "person.following" : "person.follow")}</span></button>`
    : html`<button class="btn btn--small ${on ? "btn--soft" : "btn--accent"}" type="button" data-follow="${id}" aria-pressed="${on}">${icon("users")}<span data-follow-label>${t(on ? "person.following" : "person.follow")}</span></button>`;
};

export function wireFollow(button, id, signal, onDraw) {
  const label = button.querySelector("[data-follow-label]");
  const draw = () => {
    const on = following.has(id);
    button.setAttribute("aria-pressed", String(on));
    button.classList.toggle("btn--soft", on);
    button.classList.toggle("btn--accent", !on);
    label.textContent = t(on ? "person.following" : "person.follow");
    onDraw?.(on);
  };
  button.addEventListener("click", () => {
    if (!account.user) return signIn();
    following.toggle(id, () => toast(t("save.failed"), { icon: "alert", muted: true }));
  });
  draw();
  const stop = onMeChange(draw);
  signal?.addEventListener("abort", stop);
}
