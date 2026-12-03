// Following page: for signed-in people only; anyone else is sent home. Follow on each card works in place.
import { account } from "../../core/me.js";
import { navigate } from "../../core/router.js";
import { wireFollow } from "../../components/follow-button.js";

export function init({ signal } = {}) {
  if (!account.user) return navigate("/", { replace: true });
  for (const button of document.querySelectorAll(".friend [data-follow]")) wireFollow(button, button.dataset.follow, signal);
}
