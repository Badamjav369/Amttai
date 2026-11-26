# Амтат — архитектур

Нэг repo, нэг Cloudflare config. Frontend бол build-гүй HTML/CSS/JS. Backend (Worker) болон db одоогоор хийгдээгүй, зөвхөн хавтас нь бэлэн.

## Файлын бүтэц

```
wrangler.jsonc          Cloudflare-тэй харьцах ганц config (одоо зөвхөн static site)
package.json            scripts: dev, lh, deploy
dev.mjs                 npm run dev: frontend + backend нэг port (5173), wrangler-гүй
frontend/               ← статик сайт (deploy-д шууд явна)
  index.html            ЦОРЫН ГАНЦ html: 4 css + жижиг router. URL-аар хуудсаа сонгож зурна
  css/                  яг 4 файл: tokens-primitive → tokens-context → tokens-brand → app
  js/
    views/              хуудас бүр = нэг component (зөвхөн markup + meta): home, recipes, not-found
    components/         дахин ашиглагдах хэсэг: app-shell (side-nav + top bar + footer), icons,
                        art (ангилал, hero-ийн SVG зураг), section-head, search-bar, category-card,
                        recipe-card (card, tile, save товч)
    features/<хуудас>/  хуудасны behavior (home: ангилал → /recipes; recipes: хайлт, ангилал, эрэмбэ, хадгалах товч);
                        home/burger-gl.js = WebGL2 бургер (хожуу ачаалагдана, амнаас нь шүлс асгаруулна 🤤)
    core/               бүх хуудсанд нийтлэг (i18n: mn/en, theme: light/dark, site: нэр, жил)
    data/               messages (бүх текст mn+en), recipes (дизайны түр өгөгдөл; assets/recipes/*.webp зургууд) (backend бэлэн болмогц /api/* солино)
backend/                ← Worker (хоосон)
db/migrations/          ← D1 migration (хоосон)
```

## Дүрэм

- CSS нь 4 файлаас хэтрэхгүй. Төстэй дизайн нэг class хуваалцана (`.lift`, `.tile`, `.orb`, `.btn`, `.icon-btn`, `.chip`, `.recipe-card`, `.recipe-grid`).
- Өнгө нь `data-tone="peach|sage|butter|berry|sky|lavender"`-оор солигдоно (tokens-brand.css). Зураг, tile, panel бүгд тухайн tone-г авна.
- Frontend нь зөвхөн `/api/*`-аар backend-тэй ярина. Backend нь frontend-ийн файлыг мэдэхгүй.
- Радиус, өнгө, сүүдэр бүгд token (`--radius-btn|ctrl|chip`, `--glass-*`); light/dark нь `<html data-theme>`.
- Шинэ хуудас нэмэх: `js/views/<нэр>.js` бичээд `index.html` дахь `ROUTES`-д нэг мөр нэмнэ.
- Сайтын нэр `js/core/site.js` дотор.

## Хөгжүүлэлт

`npm run dev` → http://localhost:5173. Backend (`backend/index.js`, `export default { fetch }`) үүссэн даруйд `/api/*` түүнийг нэг процесс дотроо дуудна.

Lighthouse: `npm run lh` (brotli + cache толгойтой, live reload-гүй) асаагаад Chrome-ийн Lighthouse-аар шалгана.

Deploy: `npm install` дараа нь `npm run deploy`.
