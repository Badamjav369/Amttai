# Амтат — архитектур

Нэг repo, нэг Cloudflare Worker. Frontend бол build-гүй HTML/CSS/JS (`frontend/`), Worker нь түүнийг static assets болгон үйлчилж, `/api/*`-д хариулна. Өгөгдөл D1-д, зураг R2-д.

```
browser ──/api/*──▶ Worker (backend/index.js) ──▶ D1  recipes (жор, орц, алхам)
   │                      │                  └─▶ R2  media/<recipe-id>/<uuid> (зураг)
   └──бусад URL──▶ frontend/ (static; хуудасны URL бүр → index.html)
```

## Файлын бүтэц

```
wrangler.jsonc          Worker, assets (run_worker_first: /api/*), D1 = DB, R2 = MEDIA
package.json            scripts: dev, test, lh, db:migrate, deploy
dev.mjs                 npm run dev: frontend + Worker нэг процесс, нэг port (5173), wrangler-гүй
scripts/
  local-bindings.mjs    dev ба тестэд: openD1 (node:sqlite + migrations), openR2 (хавтас)
frontend/
  index.html            router: URL → ROUTES ("/recipe/:id") → view + feature; өгөгдлийг preload хийнэ
  css/                  4 файл, @layer: tokens.primitive → tokens.context → tokens.brand → base → components → pages → utilities
  js/
    views/              хуудас: async view(params) → { title, description, html, data }
                        home, recipes, recipe, recipe-new, saved, profile, not-found, problem
    features/<хуудас>/  хуудасны behavior: init({ params, data })
    components/         app-shell, recipe-card (card, tile, save), category-card (+ scroller), dialog, toast,
                        search-bar, section-head, side-nav, site-header, site-footer, icons, art, logo
    core/               html (escape хийдэг template), api (fetch + ApiError), me (localStorage: saved, mine,
                        name), recipe-rules (шалгалт — Worker ч ашиглана), filter, format, i18n, theme, site
    data/               messages (бүх текст mn+en), categories
backend/
  index.js              router: /api/media/*, /api/recipes, /api/recipes/:id; бусад нь env.ASSETS
  recipes.js            жагсаалт, нэг жор, нэмэх (multipart + зураг), устгах (owner token)
  media.js              зургийн эхний байтыг шалгах, R2-аас үйлчлэх
  slug.js               монгол нэр → латин id ("Хонины шөл" → khoniny-shul-k3f9)
  http.js               JSON хариу, алдааны нэг хэлбэр, sha256
db/migrations/          0001_init.sql (schema, CHECK-үүд), 0002_seed.sql (анхны 15 жор)
tests/                  node:test: recipe-rules, filter, format+html, slug, api (Worker бүхэлдээ)
```

## Нэг хуудас хэрхэн зурагддаг

1. `index.html` URL-аас route олно (`/recipe/:id` → `{ id }`), тухайн хуудасны модулиуд болон өгөгдлийг (`/api/recipes`, `/api/recipes/<id>`) зэрэг татаж эхэлнэ (`modulepreload`, `preload as=fetch`).
2. `view(params)` өгөгдлөө авч markup буцаана. 404 → "олдсонгүй" хуудас; бусад алдаа (offline, timeout, 5xx) → `problem` хуудас, "Дахин оролдох" товчтой.
3. Shell (side rail, top bar, footer) + хуудас нэг удаа `innerHTML`-ээр зурагдана; бүх утга `` html`…` ``-ээр escape хийгдсэн.
4. `initAppShell()` нийтлэг зүйлсийг асаана (хадгалах зүрх, утсан дээрх кард, өмнөх хуудасны мэдээ), дараа нь хуудасны `init({ params, data })`.

## Шийдвэрүүд ба юуг сонгоогүй вэ

- **Framework-гүй, build-гүй.** Хуудас бүр нэг удаа зурагдаад, дараа нь зөвхөн жижиг DOM өөрчлөлт (hidden, aria-pressed, textContent) хийнэ. Virtual DOM, signals хэрэгтэй давтагдах асуудал гараагүй.
- **Жорын жагсаалтыг client дээр шүүнэ.** Жагсаалт жижиг (одоо 15, хязгаар 500), нэг удаа татаад хайлт/ангилал/эрэмбэ шууд (сүлжээгүй) ажиллана — request-ийн race, debounce шаардлагагүй. Жор олон мянга болвол `/api/recipes?q=&cat=&sort=` + `AbortController` + "сүүлчийн хүсэлт л ялна" хэлбэрт шилжинэ.
- **KV, Durable Object, Web Worker, Wasm ашиглаагүй.** Тохиргоо байхгүй (KV хэрэггүй), realtime хэрэгцээ байхгүй (DO хэрэггүй), CPU-ийн хүнд тооцоо байхгүй (Worker/Wasm хэрэггүй). WebGL бургер л хүнд — хожуу ачаалагддаг.
- **Shadow DOM-той Web Component биш, функц-component.** Хуудасны CSS бүх хэсэгт хүрэх ёстой (token, tone), формын талбарууд native байх ёстой (label, FormData, validation). Тиймээс light DOM + нэг class.
- **Нэвтрэлтгүй эзэмшил.** Жор нэмсэн хөтөч нууц token авна, D1 зөвхөн hash-ийг нь хадгална. Энгийн, гэхдээ хөтчийн өгөгдөл арилвал эрх алга болно — README-ийн "Хийгдээгүй зүйлс".

## Хөгжүүлэлт

`npm run dev` → http://localhost:5173. `npm test` → бүх тест. Lighthouse: `npm run lh` асаагаад Chrome-ийн Lighthouse-аар. Deploy-ийн алхмууд README-д.
