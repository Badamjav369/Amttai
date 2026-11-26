import { raw } from "../core/html.js";

// Food pictures, drawn in code: one hidden sprite, drawn once; every card uses <use href="#art-…">.
// Use with: art("poke"). Bowls are seen from above, the way a photo of a dish is taken; the piles of food are
// placed by a small seeded random generator, so every bowl looks hand-made but is always the same.
const R = (n) => Math.round(n * 10) / 10;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- small food pieces (all placed with x, y in the 120 × 120 picture) ----------
const ball = (x, y, r, c, hi = 0.45) =>
  `<circle cx="${R(x)}" cy="${R(y)}" r="${R(r)}" fill="${c}"/><circle cx="${R(x - r * 0.3)}" cy="${R(y - r * 0.32)}" r="${R(r * 0.34)}" fill="#fff" opacity="${hi}"/>`;
const blob = (x, y, rx, ry, rot, c, c2) =>
  `<g transform="translate(${R(x)} ${R(y)}) rotate(${R(rot)})"><ellipse rx="${R(rx)}" ry="${R(ry)}" fill="${c}"/><ellipse cx="${R(-rx * 0.15)}" cy="${R(-ry * 0.25)}" rx="${R(rx * 0.62)}" ry="${R(ry * 0.5)}" fill="${c2 || "#fff"}" opacity="${c2 ? 0.9 : 0.25}"/></g>`;
const cube = (x, y, s, rot, c) =>
  `<g transform="translate(${R(x)} ${R(y)}) rotate(${R(rot)})"><rect x="${R(-s / 2)}" y="${R(-s / 2)}" width="${R(s)}" height="${R(s)}" rx="${R(s * 0.3)}" fill="${c}"/><rect x="${R(-s * 0.36)}" y="${R(-s * 0.38)}" width="${R(s * 0.5)}" height="${R(s * 0.2)}" rx="${R(s * 0.1)}" fill="#fff" opacity=".32"/></g>`;
const leaf = (x, y, len, rot, c1, c2) =>
  `<g transform="translate(${R(x)} ${R(y)}) rotate(${R(rot)})"><path d="M${R(-len)} 0C${R(-len * 0.4)} ${R(-len * 0.58)} ${R(len * 0.5)} ${R(-len * 0.5)} ${R(len)} 0C${R(len * 0.5)} ${R(len * 0.5)} ${R(-len * 0.4)} ${R(len * 0.58)} ${R(-len)} 0z" fill="${c1}"/><path d="M${R(-len * 0.8)} 0H${R(len * 0.75)}" stroke="${c2}" stroke-width="1.1" stroke-linecap="round" opacity=".6"/></g>`;
const slice = (x, y, r, rim, mid, core) =>
  `<circle cx="${R(x)}" cy="${R(y)}" r="${R(r)}" fill="${rim}"/><circle cx="${R(x)}" cy="${R(y)}" r="${R(r * 0.82)}" fill="${mid}"/><circle cx="${R(x)}" cy="${R(y)}" r="${R(r * 0.4)}" fill="${core}"/>`;
const sprig = (x, y, rot, c) => leaf(x, y, 2.6, rot, c, "#fff");

// a pile: n pieces scattered in a ring sector (angles in degrees, radii in picture units) around 60,60
function pile(rand, n, a0, a1, r0, r1, make) {
  let out = "";
  for (let i = 0; i < n; i++) {
    const a = ((a0 + rand() * (a1 - a0)) * Math.PI) / 180;
    const r = r0 + rand() * (r1 - r0);
    out += make(60 + Math.cos(a) * r, 60 + Math.sin(a) * r, rand);
  }
  return out;
}

// ---------- bowls, seen from above ----------
const bowl = (inner) =>
  `<circle cx="60" cy="66" r="52" fill="url(#g-drop)"/><circle cx="60" cy="60" r="50" fill="url(#g-rim)"/><circle cx="60" cy="60" r="48" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.4"/><circle cx="60" cy="60" r="44" fill="#16172e"/><g clip-path="url(#c-bowl)">${inner}</g><circle cx="60" cy="60" r="42" fill="url(#g-in)"/><path d="M22 40A42 42 0 0 1 50 19" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="3" stroke-linecap="round"/>`;

function poke() {
  const r = rng(11);
  let s = `<circle cx="60" cy="60" r="42" fill="#f3ead4"/>`;
  s += pile(r, 34, 0, 360, 3, 40, (x, y, q) => `<ellipse cx="${R(x)}" cy="${R(y)}" rx="1.7" ry=".8" fill="#fff" opacity=".75" transform="rotate(${R(q() * 180)} ${R(x)} ${R(y)})"/>`);
  s += pile(r, 5, -100, -30, 16, 34, (x, y, q) => cube(x, y, 10 + q() * 3, q() * 80, "#ff7f55"));
  s += pile(r, 4, -22, 46, 16, 34, (x, y, q) => `<g transform="translate(${R(x)} ${R(y)}) rotate(${R(q() * 160)})"><ellipse rx="7.4" ry="4.2" fill="#76ad36"/><ellipse cx="-.8" cy="-.5" rx="5.4" ry="2.8" fill="#e2f0a4"/></g>`);
  s += pile(r, 9, 54, 118, 17, 35, (x, y) => ball(x, y, 2.7, "#6dbb4a"));
  s += pile(r, 4, 126, 186, 17, 34, (x, y) => slice(x, y, 5.6, "#4f9a3a", "#d9f1b8", "#eaf8cf"));
  s += pile(r, 14, 194, 255, 15, 36, (x, y) => ball(x, y, 1.7, "#ffd34e", 0.3));
  s += ball(60, 60, 7.5, "#ffb6a3") + `<path d="M54 60q3-5 6 0t6 0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>`;
  s += pile(r, 14, 0, 360, 8, 38, (x, y) => `<ellipse cx="${R(x)}" cy="${R(y)}" rx="1" ry=".6" fill="#2b2b2b"/>`);
  return bowl(s);
}

function chicken() {
  const r = rng(23);
  let s = `<circle cx="60" cy="60" r="42" fill="#5a9a3c"/>`;
  s += pile(r, 14, 0, 360, 6, 36, (x, y, q) => leaf(x, y, 12 + q() * 6, q() * 180, ["#69ad45", "#80c452", "#92d160"][Math.floor(q() * 3)], "#e6f7c8"));
  s += pile(r, 6, 200, 340, 14, 33, (x, y, q) => blob(x, y, 8.5, 6.2, q() * 180, "#c98238", "#e8b266"));
  s += pile(r, 5, 20, 160, 14, 33, (x, y, q) => blob(x, y, 8, 5.8, q() * 180, "#c98238", "#e8b266"));
  s += pile(r, 5, 0, 360, 22, 36, (x, y) => ball(x, y, 4.8, "#e7413a"));
  s += pile(r, 5, 0, 360, 12, 34, (x, y, q) => `<g transform="translate(${R(x)} ${R(y)}) rotate(${R(q() * 180)})"><rect x="-6" y="-1.7" width="12" height="3.4" rx="1.7" fill="#ffc633"/></g>`);
  s += pile(r, 12, 0, 360, 8, 36, (x, y) => ball(x, y, 1.5, "#ffd34e", 0.3));
  s += `<path d="M38 52q7-8 14 0t14 0t14 0" fill="none" stroke="#fff3dc" stroke-width="2.6" stroke-linecap="round" opacity=".92"/>`;
  return bowl(s);
}

function salad() {
  const r = rng(37);
  let s = `<circle cx="60" cy="60" r="42" fill="#4f9a3a"/>`;
  s += pile(r, 22, 0, 360, 4, 38, (x, y, q) => leaf(x, y, 13 + q() * 8, q() * 180, ["#5aa23d", "#78bf4a", "#8fd05a", "#a6dc6e"][Math.floor(q() * 4)], "#effad6"));
  s += pile(r, 4, 0, 360, 14, 34, (x, y) => slice(x, y, 6, "#e24a3b", "#ff8a75", "#ffc3b4"));
  s += pile(r, 4, 0, 360, 12, 34, (x, y) => slice(x, y, 5, "#3f8f3a", "#d6f0b8", "#ecf9d2"));
  s += pile(r, 5, 0, 360, 10, 36, (x, y) => ball(x, y, 2.7, "#34352c", 0.25) + `<circle cx="${R(x)}" cy="${R(y)}" r="1" fill="#b7b78c"/>`);
  s += pile(r, 7, 0, 360, 8, 36, (x, y, q) => cube(x, y, 5.5, q() * 90, "#fffaf0"));
  return bowl(s);
}

function noodlesBowl() {
  const r = rng(53);
  let s = `<circle cx="60" cy="60" r="42" fill="#e3a94a"/>`;
  for (let k = 0; k < 7; k++) {
    const rr = 6 + k * 5.4;
    let d = "";
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const rad = rr + Math.sin(a * (5 + k) + k) * 1.8;
      d += `${i ? "L" : "M"}${R(60 + Math.cos(a) * rad)} ${R(60 + Math.sin(a) * rad)}`;
    }
    s += `<path d="${d}z" fill="none" stroke="#f3c867" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}z" fill="none" stroke="#ffe7a6" stroke-width="1.3" stroke-linecap="round" opacity=".8" transform="translate(-.6 -.8)"/>`;
  }
  s += pile(r, 4, 200, 340, 14, 32, (x, y, q) => blob(x, y, 8, 4.6, q() * 180, "#8f4f33", "#bd7a55"));
  s += `<g transform="translate(46 70)"><ellipse rx="10" ry="8" fill="#fff"/><circle cx="1" cy="0" r="4.6" fill="#ffae2b"/><circle cx="-.6" cy="-1.4" r="1.5" fill="#fff" opacity=".6"/></g><g transform="translate(74 52)"><ellipse rx="10" ry="8" fill="#fff"/><circle cx="1" cy="0" r="4.6" fill="#ffae2b"/><circle cx="-.6" cy="-1.4" r="1.5" fill="#fff" opacity=".6"/></g>`;
  s += pile(r, 14, 0, 360, 12, 38, (x, y) => `<circle cx="${R(x)}" cy="${R(y)}" r="2" fill="none" stroke="#6fbd5a" stroke-width="1.3"/>`);
  s += pile(r, 6, 0, 360, 10, 36, (x, y) => ball(x, y, 1.8, "#f08a2b", 0.3));
  return bowl(s);
}

function soup() {
  const r = rng(71);
  let s = `<circle cx="60" cy="60" r="42" fill="#d9ae76"/><circle cx="60" cy="60" r="34" fill="#ecd0a0"/>`;
  let d = "";
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * Math.PI * 5;
    const rad = 2 + (i / 90) * 24;
    d += `${i ? "L" : "M"}${R(60 + Math.cos(a) * rad)} ${R(60 + Math.sin(a) * rad)}`;
  }
  s += `<path d="${d}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".9"/>`;
  s += pile(r, 6, 0, 360, 16, 33, (x, y, q) => blob(x, y, 6.4, 4.6, q() * 180, "#b88f60", "#e6cfa8"));
  s += pile(r, 14, 0, 360, 8, 38, (x, y, q) => sprig(x, y, q() * 180, "#4fa03a"));
  s += pile(r, 14, 0, 360, 6, 38, (x, y) => `<circle cx="${R(x)}" cy="${R(y)}" r=".9" fill="#3a2b20"/>`);
  return bowl(s);
}

function fruit() {
  const r = rng(89);
  let s = `<circle cx="60" cy="60" r="42" fill="#f6f1ff"/>`;
  s += pile(r, 5, 200, 330, 14, 33, (x, y) => ball(x, y, 6.4, "#ef3b4f") + `<path d="M${R(x - 3)} ${R(y - 5.6)}l3 2.4 3-2.4" fill="none" stroke="#4fa03a" stroke-width="1.6" stroke-linecap="round"/>` + [[-2, -1], [2, 0], [0, 2.4], [-2.4, 2.6]].map(([dx, dy]) => `<circle cx="${R(x + dx)}" cy="${R(y + dy)}" r=".6" fill="#ffe08a"/>`).join(""));
  s += pile(r, 4, 20, 120, 14, 34, (x, y, q) => {
    let seeds = "";
    for (let i = 0; i < 10; i++) seeds += `<circle cx="${R(x + Math.cos(i * 0.63) * 2.7)}" cy="${R(y + Math.sin(i * 0.63) * 2.7)}" r=".5" fill="#1d2a14"/>`;
    return slice(x, y, 6.2, "#8bb344", "#bde05f", "#f3f8c9") + seeds;
  });
  s += pile(r, 10, 125, 195, 14, 36, (x, y) => ball(x, y, 3.2, "#4a5fc9", 0.4) + `<circle cx="${R(x + 0.4)}" cy="${R(y + 0.6)}" r=".8" fill="#2b3a8f"/>`);
  s += pile(r, 4, 330, 380, 14, 34, (x, y, q) => blob(x, y, 8, 3.8, q() * 180, "#ff9d2e", "#ffc15c"));
  s += pile(r, 5, 240, 330, 16, 36, (x, y, q) => cube(x, y, 7, q() * 90, "#ffc23f"));
  s += pile(r, 3, 0, 360, 8, 22, (x, y, q) => leaf(x, y, 6, q() * 180, "#4fa03a", "#dff5c0"));
  return bowl(s);
}

// ---------- the rest ----------
const SHADOW = '<ellipse cx="60" cy="106" rx="40" ry="5.5" fill="url(#g-drop)"/>';
const SHADOW_ROUND = '<circle cx="60" cy="66" r="52" fill="url(#g-drop)"/>';

const DUMPLING = `<path d="M-19 9c-1-15 8-24 19-24s20 9 19 24c0 4-9 7-19 7s-18-3-19-7z" fill="url(#g-cream)" stroke="#d6b87c" stroke-width="1.6" stroke-linejoin="round"/><path d="M-10 -9l3.5 9M0 -12v11M10 -9l-3.5 9" fill="none" stroke="#cfae72" stroke-width="1.8" stroke-linecap="round"/><circle cx="0" cy="-14" r="3.2" fill="#f1dcb8" stroke="#d6b87c" stroke-width="1.2"/><ellipse cx="-8" cy="-2" rx="5" ry="2.4" fill="#fff" opacity=".5"/>`;

function pizza() {
  const r = rng(101);
  let s = `${SHADOW_ROUND}<circle cx="60" cy="60" r="49" fill="url(#g-dough)"/><circle cx="60" cy="60" r="41" fill="url(#g-pizza)"/>`;
  s += pile(r, 10, 0, 360, 4, 38, (x, y, q) => `<ellipse cx="${R(x)}" cy="${R(y)}" rx="${R(4 + q() * 4)}" ry="${R(2.4 + q() * 2)}" fill="#fff0a8" opacity=".55" transform="rotate(${R(q() * 180)} ${R(x)} ${R(y)})"/>`);
  s += [0, 60, 120].map((a) => `<path d="M60 60L${R(60 + Math.cos((a * Math.PI) / 180) * 49)} ${R(60 + Math.sin((a * Math.PI) / 180) * 49)}M60 60L${R(60 - Math.cos((a * Math.PI) / 180) * 49)} ${R(60 - Math.sin((a * Math.PI) / 180) * 49)}" stroke="#b9772c" stroke-width="1.2" opacity=".4"/>`).join("");
  const spots = [[60, 60], [44, 46], [77, 45], [43, 74], [78, 74], [60, 36], [60, 84], [31, 60], [89, 60]];
  s += spots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.2" fill="#c9362b"/><circle cx="${x}" cy="${y}" r="5.8" fill="#e05340"/><circle cx="${x - 2}" cy="${y - 1.5}" r=".9" fill="#a8281f"/><circle cx="${x + 2}" cy="${y + 1}" r=".9" fill="#a8281f"/><circle cx="${x + 0.5}" cy="${y + 2.8}" r=".8" fill="#a8281f"/><circle cx="${x - 2}" cy="${y - 2.6}" r="1.6" fill="#fff" opacity=".35"/>`).join("");
  s += [[52, 53, 30], [69, 66, 160], [50, 68, 100], [70, 52, 250]].map(([x, y, a]) => leaf(x, y, 4.6, a, "#3f9a3a", "#d6f0b8")).join("");
  s += [[36, 48], [84, 70], [66, 40], [54, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#2c2c26"/><circle cx="${x}" cy="${y}" r="1" fill="#b4b48a"/>`).join("");
  return s + `<circle cx="60" cy="60" r="49" fill="url(#g-gloss)"/>`;
}

function donut() {
  const r = rng(131);
  const ring = (R1, R2) => `M${60 - R1} 60a${R1} ${R1} 0 1 0 ${2 * R1} 0a${R1} ${R1} 0 1 0 ${-2 * R1} 0zM${60 - R2} 60a${R2} ${R2} 0 1 0 ${2 * R2} 0a${R2} ${R2} 0 1 0 ${-2 * R2} 0z`;
  let s = `${SHADOW_ROUND}<path fill-rule="evenodd" d="${ring(47, 13)}" fill="url(#g-dough)"/><path fill-rule="evenodd" d="${ring(42, 16.5)}" fill="url(#g-pink)"/>`;
  const colors = ["#fff", "#ffd23f", "#4fc3f7", "#7bd36a", "#b388ff", "#ff7043"];
  s += pile(r, 26, 0, 360, 21, 38, (x, y, q) => `<rect x="-3.2" y="-.9" width="6.4" height="1.8" rx=".9" fill="${colors[Math.floor(q() * colors.length)]}" transform="translate(${R(x)} ${R(y)}) rotate(${R(q() * 180)})"/>`);
  return s + `<path d="M24 42A40 40 0 0 1 48 24" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="3.2" stroke-linecap="round"/>`;
}

const SYMBOLS = {
  poke: poke(),
  chicken: chicken(),
  salad: salad(),
  noodles: noodlesBowl(),
  soup: soup(),
  fruit: fruit(),
  pizza: pizza(),
  donut: donut(),

  burger: `${SHADOW}<path d="M18 84h84v3a11 11 0 0 1-11 11H29a11 11 0 0 1-11-11z" fill="url(#g-bun)"/><rect x="14" y="72" width="92" height="15" rx="7.5" fill="url(#g-patty)"/><path d="M13 67h94l-6 10-9-4-5 15-6-14-8 5-8-6-8 6-8-6-9 4-6-10z" fill="url(#g-cheese)" stroke="#ffc53d" stroke-width="3" stroke-linejoin="round"/><ellipse cx="38" cy="87" rx="2.6" ry="3.4" fill="#ffc53d"/><rect x="18" y="60" width="84" height="9" rx="4.5" fill="#e8493a"/><rect x="24" y="61.5" width="40" height="2.6" rx="1.3" fill="#fff" opacity=".3"/><path d="M14 62q4-8 8-1t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0t8 0q4-6 8 1v4H14z" fill="#7fc94b" stroke="#62ad34" stroke-width="1.4" stroke-linejoin="round"/><path d="M16 58C15 30 35 14 60 14s45 16 44 44z" fill="url(#g-bun)"/><g fill="#fff3d2"><ellipse cx="42" cy="30" rx="3.6" ry="1.8" transform="rotate(-30 42 30)"/><ellipse cx="62" cy="24" rx="3.6" ry="1.8"/><ellipse cx="80" cy="32" rx="3.6" ry="1.8" transform="rotate(30 80 32)"/><ellipse cx="52" cy="42" rx="3.6" ry="1.8" transform="rotate(-12 52 42)"/><ellipse cx="72" cy="45" rx="3.6" ry="1.8" transform="rotate(14 72 45)"/><ellipse cx="32" cy="46" rx="3.6" ry="1.8" transform="rotate(-50 32 46)"/><ellipse cx="90" cy="48" rx="3.6" ry="1.8" transform="rotate(50 90 48)"/></g><path d="M28 38C33 27 44 21 56 19" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" opacity=".5"/>`,

  drink: `${SHADOW}<path d="M33 22h54l-6.5 78q-.4 4-4.5 4H44q-4.100 0-4.500-4z" fill="#fff" opacity=".4"/><path d="M36 40h48l-4.600 59q-.3 3-4 3H44.600q-3.700 0-4-3z" fill="url(#g-drink)"/><path d="M70 8 59 72" fill="none" stroke="#ef476f" stroke-width="5" stroke-linecap="round"/><path d="M68.500 16 66 28M65 36l-2.500 12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".7"/><g fill="#fff" opacity=".6"><rect x="45" y="52" width="14" height="14" rx="4" transform="rotate(-12 52 59)"/><rect x="62" y="62" width="14" height="14" rx="4" transform="rotate(10 69 69)"/><rect x="50" y="78" width="13" height="13" rx="4" transform="rotate(-8 56 84)"/></g><path d="M33 22h54l-6.500 78q-.4 4-4.500 4H44q-4.100 0-4.500-4z" fill="none" stroke="#fff" stroke-width="2.4" opacity=".85"/><path d="M40 30l3.500 62" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/><circle cx="88" cy="26" r="13" fill="#ffe35e" stroke="#fff6b0" stroke-width="3"/><path d="M88 13v26M75 26h26M79 17l18 18M97 17 79 35" fill="none" stroke="#fff6c8" stroke-width="1.8"/><circle cx="88" cy="26" r="2.600" fill="#fff6c8"/>${leaf(48, 21, 7, -35, "#4fb04a", "#dff5c0")}${leaf(57, 18, 6, 20, "#6cc35a", "#dff5c0")}`,

  cake: `${SHADOW}<ellipse cx="60" cy="100" rx="50" ry="8" fill="url(#g-plate)"/><rect x="22" y="70" width="76" height="28" rx="8" fill="url(#g-choc)"/><rect x="22" y="63" width="76" height="9" rx="4.500" fill="url(#g-cream)"/><rect x="22" y="44" width="76" height="21" rx="8" fill="url(#g-choc)"/><path d="M20 44a9 9 0 0 1 9-9h62a9 9 0 0 1 9 9v6q0 5-4 5t-4-5v4q0 6-5 6t-5-6v6q0 6-5 6t-5-6v-3q0 5-5 5t-5-5v6q0 5-5 5t-5-5v-4q0 4-4 4t-4-4v-3q0 5-5 5t-5-5z" fill="#3a1f14"/><path d="M30 41h34" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round" opacity=".28"/><g fill="#6b3d28"><rect x="40" y="30" width="14" height="4" rx="2" transform="rotate(-18 47 32)"/><rect x="70" y="31" width="14" height="4" rx="2" transform="rotate(14 77 33)"/></g><path d="M60 28c1-7 6-10 11-10" fill="none" stroke="#5a3b22" stroke-width="2.400" stroke-linecap="round"/><circle cx="60" cy="34" r="8" fill="#d6203a"/><circle cx="57" cy="31" r="2.400" fill="#fff" opacity=".55"/>`,

  dumpling: `${SHADOW}<ellipse cx="60" cy="88" rx="51" ry="17" fill="url(#g-plate)"/><ellipse cx="60" cy="86" rx="41" ry="11.500" fill="#eef1fa"/><g transform="translate(60 68) scale(.95)">${DUMPLING}</g><g transform="translate(36 84)">${DUMPLING}</g><g transform="translate(84 84)">${DUMPLING}</g><path d="M50 48c-4-6 4-8 0-14M62 44c-4-7 4-9 0-16M74 48c-4-6 4-8 0-14" fill="none" stroke="#fff" stroke-width="3.200" stroke-linecap="round" opacity=".7"/>`,

  mix: `${SHADOW_ROUND}<circle cx="60" cy="60" r="47" fill="url(#g-wood)"/><circle cx="60" cy="60" r="47" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="2"/><use href="#art-burger" x="18" y="20" width="48" height="48"/><use href="#art-pizza" x="56" y="30" width="44" height="44"/><use href="#art-donut" x="32" y="58" width="38" height="38"/><circle cx="60" cy="60" r="47" fill="url(#g-gloss)"/>`,

  // floating pieces around the page
  leaf: `<path d="M18 102C16 52 56 14 106 14c2 50-34 90-88 88z" fill="url(#g-green)"/><path d="M22 98C50 72 74 46 100 20" fill="none" stroke="#e4f7bd" stroke-width="3" stroke-linecap="round" opacity=".8"/><path d="M46 72l4-18M62 58l6-16M34 84l-6-12" fill="none" stroke="#e4f7bd" stroke-width="2" stroke-linecap="round" opacity=".55"/>`,
  cube: `<path d="M60 14 100 34 60 54 20 34z" fill="#ffeaa3" stroke="#ffeaa3" stroke-width="6" stroke-linejoin="round"/><path d="M20 34 60 54v48L20 82z" fill="#ffcf5a" stroke="#ffcf5a" stroke-width="6" stroke-linejoin="round"/><path d="M100 34 60 54v48l40-20z" fill="#f1b23a" stroke="#f1b23a" stroke-width="6" stroke-linejoin="round"/>`,
  tomato: `<circle cx="60" cy="60" r="46" fill="#e5483c"/><circle cx="60" cy="60" r="38" fill="#ff7d68"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="${R(60 + Math.cos(((a - 90) * Math.PI) / 180) * 19)}" cy="${R(60 + Math.sin(((a - 90) * Math.PI) / 180) * 19)}" rx="9" ry="12" fill="#ffc2a8" transform="rotate(${a} ${R(60 + Math.cos(((a - 90) * Math.PI) / 180) * 19)} ${R(60 + Math.sin(((a - 90) * Math.PI) / 180) * 19)})"/>`).join("")}<circle cx="60" cy="60" r="7" fill="#ffe3cf"/><circle cx="60" cy="60" r="46" fill="url(#g-gloss)"/>`,
  stopwatch: `<rect x="53" y="5" width="14" height="10" rx="3" fill="#b9500a"/><rect x="46" y="11" width="28" height="8" rx="4" fill="#f26b0a"/><path d="M93 30l7-7" stroke="#f26b0a" stroke-width="8" stroke-linecap="round"/><circle cx="60" cy="68" r="46" fill="#f26b0a"/><circle cx="60" cy="68" r="46" fill="url(#g-gloss)"/><circle cx="60" cy="68" r="37" fill="#fff8ef"/><path d="M60 68V36A32 32 0 0 1 92 68z" fill="#ffd2c2"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(0 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(30 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(60 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(90 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(120 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(150 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(180 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(210 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(240 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(270 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(300 60 68)"/><path d="M60 34 v4" stroke="#c9a994" stroke-width="2.4" stroke-linecap="round" transform="rotate(330 60 68)"/><path d="M60 68H86" stroke="#2f1d15" stroke-width="5.5" stroke-linecap="round"/><circle cx="60" cy="68" r="6.5" fill="#2f1d15"/><circle cx="60" cy="68" r="2.4" fill="#ffb199"/>`,
  egg: `<path d="M22 60c-4-22 14-38 36-36 20-3 42 6 42 30 2 24-16 42-40 40-24 3-36-12-38-34z" fill="#e8d9c4"/><path d="M22 56c-4-22 14-36 36-34 20-3 42 6 42 28 2 22-16 40-40 38-24 3-36-12-38-32z" fill="#fff"/><circle cx="58" cy="54" r="19" fill="#ffa91f"/><circle cx="58" cy="54" r="19" fill="url(#g-gloss)"/><circle cx="50" cy="46" r="5" fill="#fff" opacity=".7"/>`,
  carrot: `<g transform="rotate(38 60 60)"><path d="M52 24c-2-14 4-20 8-20s10 6 8 20z" fill="#4f9c36"/><path d="M60 26c-10-6-16-16-12-22 8 0 12 10 12 22zM60 26c10-6 16-16 12-22-8 0-12 10-12 22z" fill="#78bf4a"/><path d="M44 30c0-5 4-8 16-8s16 3 16 8c1 18-6 50-13 80q-3 6-6 0c-7-30-14-62-13-80z" fill="#ff8a3d"/><path d="M48 32c-1 16 5 46 11 70" fill="none" stroke="#ffc08a" stroke-width="4" stroke-linecap="round" opacity=".75"/><path d="M52 52h7M62 72h7M56 90h5" stroke="#e46a1f" stroke-width="2.6" stroke-linecap="round" opacity=".7"/></g>`,
  pepper: `<g transform="rotate(-20 60 60)"><path fill-rule="evenodd" d="M16 60a44 38 0 1 0 88 0a44 38 0 1 0-88 0zM38 60a22 18 0 1 0 44 0a22 18 0 1 0-44 0z" fill="#f08a2b"/><path d="M24 50a40 34 0 0 1 40-24" fill="none" stroke="#ffc27a" stroke-width="5" stroke-linecap="round" opacity=".8"/></g>`,
};


const DEFS = `<defs>
<clipPath id="c-bowl"><circle cx="60" cy="60" r="42"/></clipPath>
<radialGradient id="g-drop"><stop offset=".6" stop-color="#3a3b6a" stop-opacity=".24"/><stop offset="1" stop-color="#3a3b6a" stop-opacity="0"/></radialGradient>
<linearGradient id="g-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#70719a"/><stop offset=".45" stop-color="#3b3c63"/><stop offset="1" stop-color="#1f2038"/></linearGradient>
<radialGradient id="g-in"><stop offset=".72" stop-color="#1b1c3a" stop-opacity="0"/><stop offset="1" stop-color="#1b1c3a" stop-opacity=".42"/></radialGradient>
<radialGradient id="g-gloss" cx=".3" cy=".25" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="g-bun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbc873"/><stop offset=".6" stop-color="#e59a3a"/><stop offset="1" stop-color="#c77a28"/></linearGradient>
<linearGradient id="g-patty" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7d4528"/><stop offset="1" stop-color="#3e2012"/></linearGradient>
<linearGradient id="g-cheese" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd957"/><stop offset="1" stop-color="#f5a91f"/></linearGradient>
<linearGradient id="g-dough" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4c985"/><stop offset="1" stop-color="#d4913f"/></linearGradient>
<radialGradient id="g-pizza"><stop offset="0" stop-color="#ffd86e"/><stop offset="1" stop-color="#f3a63a"/></radialGradient>
<linearGradient id="g-pink" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffa9c0"/><stop offset="1" stop-color="#ff6f98"/></linearGradient>
<linearGradient id="g-choc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d5739"/><stop offset="1" stop-color="#4c2b1c"/></linearGradient>
<linearGradient id="g-drink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8"/><stop offset="1" stop-color="#ffc933"/></linearGradient>
<linearGradient id="g-cream" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaee"/><stop offset="1" stop-color="#f1dcb8"/></linearGradient>
<linearGradient id="g-plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e3e8f6"/></linearGradient>
<linearGradient id="g-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2b075"/><stop offset="1" stop-color="#b9803d"/></linearGradient>
<linearGradient id="g-green" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a7dd62"/><stop offset="1" stop-color="#4f9c36"/></linearGradient>
</defs>`;

// put this once in the page; the pictures below point at it
export const ART_SPRITE = raw(`<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">${DEFS}${Object.entries(SYMBOLS)
  .map(([id, body]) => `<symbol id="art-${id}" viewBox="0 0 120 120">${body}</symbol>`)
  .join("")}</svg>`);

export const art = (name, className = "art") =>
  raw(`<svg class="${className}" viewBox="0 0 120 120" aria-hidden="true"><use href="#art-${name}"/></svg>`);
