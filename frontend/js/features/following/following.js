// Following page: for signed-in people only; anyone else is sent home.
import { account } from "../../core/me.js";
import { navigate } from "../../core/router.js";

export function init() {
  if (!account.user) navigate("/", { replace: true });
}
