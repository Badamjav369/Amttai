// "Sign in with Google" by moving the page itself to Google and back (no popup, no third-party cookies, so it works
// in every browser, Incognito included). OpenID Connect, implicit flow: Google sends an ID token back in the address's
// #fragment; the server checks it (backend/auth.js google) together with the nonce made here.
//   startGoogle(clientId)   remembers where you were, goes to Google
//   finishGoogle()          on /auth/google: the token from the address → signed in → { back } (where to return)
// Google Console: the client's "Authorized redirect URIs" list <site>/auth/google (and http://localhost:5173/auth/google).
import { loginWithGoogle } from "./api.js";
import { lang } from "./i18n.js";

const KEY = "google-auth";
const random = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/[+/=]/g, "");
const redirectUri = () => `${location.origin}/auth/google`;

export function startGoogle(clientId) {
  const state = random();
  const nonce = random();
  const back = location.pathname + location.search;
  sessionStorage.setItem(KEY, JSON.stringify({ state, nonce, back }));
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: "id_token",
    scope: "openid email profile",
    nonce,
    state,
    prompt: "select_account",
    hl: lang,
  });
  location.assign(url);
}

// the answer Google put in the address, checked against what this tab sent; the address is cleaned at once
export async function finishGoogle() {
  const answer = new URLSearchParams(location.hash.slice(1));
  history.replaceState(history.state, "", location.pathname); // the token never stays in the address or the history
  const sent = JSON.parse(sessionStorage.getItem(KEY) || "null");
  sessionStorage.removeItem(KEY);
  const back = sent?.back && sent.back.startsWith("/") && !sent.back.startsWith("//") ? sent.back : "/";
  if (answer.get("error")) return { back, error: answer.get("error") === "access_denied" ? "cancelled" : "google" };
  if (!sent || answer.get("state") !== sent.state || !answer.get("id_token")) return { back, error: "google" };
  const me = await loginWithGoogle(answer.get("id_token"), sent.nonce);
  return { back, me };
}
