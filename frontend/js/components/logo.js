import { raw } from "../core/html.js";

// The amttai mark: a happy bowl (closed smiling eyes, rosy cheeks, a little tongue out: "амттай" — tasty) with three
// wisps of steam that rise when the logo is pointed at. White on its own; the warm squircle behind it is .brand__mark.
export const logo = () =>
  raw(`<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><g class="logo__steam" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"><path d="M11 12.8c-1.7-1.7 1.7-2.8 0-5"/><path d="M16 11.8c-1.9-1.9 1.9-3.2 0-6.4"/><path d="M21 12.8c-1.7-1.7 1.7-2.8 0-5"/></g><rect x="3.5" y="15" width="25" height="3.2" rx="1.6" fill="#fff"/><path d="M5.5 17.6h21a10.5 10.5 0 0 1-21 0z" fill="#fff"/><rect x="12" y="27.3" width="8" height="2.4" rx="1.2" fill="#fff"/><circle cx="9.7" cy="23.2" r="1.25" fill="#ffb59a"/><circle cx="22.3" cy="23.2" r="1.25" fill="#ffb59a"/><path d="M10.7 21.3q1.2-1.5 2.4 0M18.9 21.3q1.2-1.5 2.4 0M13 23q3 2.7 6 0" fill="none" stroke="#f2580c" stroke-width="1.55" stroke-linecap="round"/><path d="M15.6 24.4q.9 1.9 1.9.1" fill="#ff5d8f"/></svg>`);
