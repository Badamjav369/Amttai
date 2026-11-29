// Opens the sign-in window. The window itself (and Google's script) is loaded only when someone needs it.
//   if (await signIn()) …   resolves true when the person is signed in, false when the window was closed
export const signIn = (options) => import("./auth-dialog.js").then((m) => m.openAuth(options));
