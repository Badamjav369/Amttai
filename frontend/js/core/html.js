// Markup with safe defaults. Every value put into html`…` is escaped, so text a person typed (a recipe title, a
// step) can never become markup. Values that are already markup — another html`…`, or raw() for the site's own
// SVG strings — go in as they are. Arrays are joined; null, undefined and false print nothing.
//   html`<h3>${recipe.title}</h3>${items.map((i) => html`<li>${i}</li>`)}`
const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

class SafeHTML {
  constructor(text) {
    this.text = text;
  }
  toString() {
    return this.text;
  }
}

export const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
export const raw = (markup) => new SafeHTML(String(markup));

const part = (v) => (v == null || v === false ? "" : v instanceof SafeHTML ? v.text : Array.isArray(v) ? v.map(part).join("") : esc(v));

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += part(values[i]) + strings[i + 1];
  return new SafeHTML(out);
}
