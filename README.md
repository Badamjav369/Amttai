# Амтат (Amtat) — Өнөөдөр юу идэх вэ?

Завгүй залуус, оюутнуудад зориулсан хоолны жорын сайт: хурдан, хямд, олон төрлийн хоол. Хэрэглэгч жор үзэж, хадгалж, өөрөө жороо нэмнэ. Сайт хоёр хэлтэй (mn / en), light / dark загвартай.

**Төлөв:** 2-р шат — бүрэн ажиллагаатай. Frontend + Cloudflare Worker backend (D1 өгөгдөл, R2 зураг). Хуудас: нүүр, бүх жор, жорын дэлгэрэнгүй, жор нэмэх, хадгалсан, профайл. Бүртгэл (нэвтрэлт) хараахан байхгүй — доорх "Хийгдээгүй зүйлс"-ийг хар.

## Ажиллуулах

Node.js **22.13+** хэрэгтэй (`node:sqlite` ашигладаг). Build, dependency байхгүй (зөвхөн deploy-д `wrangler`).

```bash
npm run dev      # http://localhost:5173 — frontend + backend нэг port, нэг процесс, live reload
npm test         # node:test — дүрэм, шүүлтүүр, формат, API-г бүхэлд нь (15 тест)
npm run lh       # Lighthouse-д зориулсан горим (brotli, cache, live reload-гүй)
```

`npm run dev` нь wrangler-гүйгээр backend-ийг ажиллуулна: D1-ийн оронд `.data/dev.sqlite` (эхлэхдээ `db/migrations/*.sql`-ийг дарааллаар нь нэг удаа хэрэгжүүлнэ), R2-ийн оронд `.data/media/` хавтас. Анхны 15 жор руу буцах бол `.data/`-г устгаад дахин асаа. Backend-ийн файл өөрчилбөл серверээ дахин асаана (frontend нь live reload).

Өөр port: `PORT=3000 npm run dev`. Хуудас бүрийн URL нь `index.html`-ийг буцаана, хуудсыг browser доторх router зурна.

### Cloudflare руу анх удаа deploy хийх

```bash
npm install
npx wrangler d1 create food-recipe-db          # гарсан database_id-г wrangler.jsonc-д тавина
npx wrangler r2 bucket create food-recipe-media
npm run db:migrate                             # schema + анхны жорууд (remote D1)
npm run deploy
```

## UX: хэнд, юунд зориулсан бэ

- **Зорилго:** "Өнөөдөр юу идэх вэ?" гэдэг асуултад 1 минутад хариу олох, тэгээд жороо дагаж хийж дуусгах. Амжилтын хэмжүүр: нүүрээс жор нээх хүртэлх товшилт (≤2), жорыг дуусгах хувь, жор нэмэх форм дээрх алдаа.
- **Хэрэглэгч:** (1) хоол хийх гэж буй оюутан — цаг, үнэ, орц хамгийн чухал; (2) жороо хуваалцах хүн — формыг алдаагүй, хурдан бөглөх нь чухал.
- **Аялал:** өлсөв → хурдан/хямд жор шүүнэ → орц байгаа эсэхээ харна → хүний тоонд тааруулна → алхмаа тэмдэглэж хийнэ → таалагдвал хадгална.
- **Мэдээллийн ачаалал:** жорын хуудсанд шийдвэр гаргах 4 баримт (хугацаа, илчлэг, үнэ, үнэлгээ) хамгийн дээр; орц ба алхам зэрэгцээ.
- **Ой санамжийн ачаалал:** систем тооцоолно — хүний тоо солиход орц бүр дахин бодогдоно, алхам бүр тэмдэглэгдэж явц харагдана, жор нэмэх үед ✓/× жагсаалт юу дутууг хэлнэ, алдаа бүр яг тэр талбарын доор, дээд талд холбоостой жагсаалт.

## Бүтэц

```
frontend/index.html             ганц html: 4 css + router (ROUTES: "/recipe/:id" маягийн зам)
frontend/css/                   яг 4 файл, @layer-ээр: tokens-primitive → tokens-context → tokens-brand → app
frontend/js/views/              хуудас = async view(params) → { title, description, html, data }
frontend/js/features/<хуудас>/  хуудасны behavior: init({ params, data })
frontend/js/components/         дахин ашиглах хэсэг (recipe-card, category-card, dialog, toast, search-bar …)
frontend/js/core/               html (аюулгүй template), api, me (хадгалсан/миний жор), recipe-rules, filter, format, i18n, theme, site
frontend/js/data/               messages.js (бүх текст mn+en), categories.js (ангилал)
backend/                        Worker: index.js (router), recipes.js, media.js, slug.js, http.js
db/migrations/                  0001_init.sql (schema), 0002_seed.sql (анхны 15 жор, mn+en орц/алхамтай)
scripts/local-bindings.mjs      dev болон тестэд D1, R2-ийн орлох хувилбар
tests/                          node:test
dev.mjs  wrangler.jsonc  RESULTS.md (хэмжилт, нотолгоо)
```

Дэлгэрэнгүй: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Хөгжүүлэхдээ заавал барих дүрэм

Хүн болон AI хоёуланд хамаарна. Өөрчлөлт хийхээсээ өмнө уншаарай.

**Дизайн ба CSS**
- CSS нь 4 файлаас хэтрэхгүй. Дараалал нь `@layer tokens.*, base, components, pages, utilities` (tokens-primitive.css-ийн эхэнд нэг удаа зарлагдсан). Хүч нь layer-ээс ирнэ: selector-оо нэг class-аар бич, ID selector, `!important` бүү ашигла.
- Төстэй дизайн нэг class хуваалцана (`.btn`, `.icon-btn`, `.chip`, `.tile`, `.orb`, `.lift`, `.panel`, `.segmented`, `.page-head`, `.recipe-card`, `.recipe-grid`, `.section-head`, `.empty`, `.input`, `.pick`). Шинэ дизайн хийхээсээ өмнө байгаа class-аа дахин ашиглаж болох эсэхийг хар.
- Өнгө, радиус, сүүдрийг хатуу бичихгүй, token ашигла: `var(--radius-btn | -ctrl | -chip | -1…4)`, `--glass-*`, `--surface-*`, `--field-*`, `--danger-*`, `--orange-*`. `[data-theme="light|dark"]` нь `<html>` дээр.
- Хоолны өнгөт хэсэг `data-tone="peach|sage|butter|berry|sky|lavender"`-оор солигдоно (`--panel-bg`, `--tile-bg`; текст доор нь байх бол `--tint-bg` — dark дээр ч уншигдана).
- Keyboard focus нь `outline` (box-shadow биш) — ямар ч сүүдэр нуухгүй. `outline: none`-г орлуулалтгүй бүү бич.
- Glass (`backdrop-filter`) өгөхдөө хэмжээтэй: олон давхарласан blur Lighthouse-ийг бууруулна.
- Breakpoint: утас ≤699px, tablet ≤899px, том дэлгэц ≥1180px. Шинэ UI-г 390px ба 1440px дээр, light ба dark-д заавал шалга.
- Кард бүр **ижил хэмжээтэй** (`aspect-ratio`), дотор агуулга нэмэгдэхэд өөрчлөгдөхгүй. Товчнууд зөвхөн hover (утсан дээр товших)-д гарна, байршил хөдлөхгүй.
- Хөдөлгөөн нь `transform`/`opacity`-оор; `prefers-reduced-motion` үед бүгд зогсоно.

**Текст ба хэл**
- UI-ийн бүх текст `data/messages.js`-д **mn болон en хоёуланд** нэмэгдэнэ; кодод `t("key")`, жорын нэр зэрэг хос утгыг `tr({ mn, en })`-ээр авна. Текстийг HTML дотор шууд бичихгүй.
- Энгийн, түгээмэл нэр томъёог орчуулахгүй, англиар үлдээ (CV, UI, Add recipe гэх мэт).
- Монгол фонт нь Ө, Ү үсэгтэй байх ёстой (одоо Nunito). Огноог монголоор гараар бичнэ (бүх browser-т монгол сарын нэр байдаггүй).
- UI дотор "хэрхэн ажилладаг" гэсэн тайлбар, процессын текст бүү нэм. Нэг дэлгэц дээр ижил мэдээллийг хоёр газар бүү давтаж харуул.
- Буцаах боломжгүй үйлдэл (устгах, шинээр эхлэх) бүр `confirmDialog`-оор: юу, юунд нөлөөлөх, буцаах боломжгүй гэдгийг хэлнэ.

**Өгөгдөл ба жор**
- Жор (API-аас): `{ id, title: {mn,en}, author, tone, minutes, servings, kcal, cost: "cheap"|"mid", cats: [...], rating, photo, createdAt }`; дэлгэрэнгүйд нэмээд `ingredients: [{ amount, unit, name: {mn,en} }]`, `steps: [{mn,en}]`. `cats` нь `data/categories.js`-ийн id (шинэ ангилал нэмбэл `messages.js`-д `filter.<id>` хоёр хэлээр).
- Хүчинтэй жор гэж юу вэ гэдэг нь **ганц** газар: `core/recipe-rules.js`. Форм ч, Worker ч үүнийг ашиглана — дүрэм солих бол тэнд нэг л удаа.
- Зураг хэрэглэгчээс ирнэ: ямар ч хэмжээ, өнгөтэй байж болно (`object-fit: cover`). Зураггүй бол хүрээ харагдана. Бидний зураг: квадрат, ≤560px, WebP, `loading="lazy"`.
- Нүүр хуудсанд зөвхөн: hero, ангилал (→ `/recipes`), "Өнөөдрийн жор" (өдөр бүр хамгийн өндөр үнэлгээтэй 5-аас солигдоно), "Хурдан хийгдэх хоолнууд" (8), "Шинэ" (4). Нэг жор нүүрэнд хоёр удаа гарахгүй.

**Код**
- Framework, build, шинэ dependency нэмэхгүй. Native ESM, нэг файл нэг үүрэгтэй.
- Markup бүр `` html`…` `` (core/html.js)-ээр: доторх утга бүр автоматаар escape хийгдэнэ, тиймээс хэрэглэгчийн бичсэн текст хэзээ ч HTML болохгүй. Сайтын өөрийн SVG-г л `raw()`-оор оруулна. Энгийн template string-ийг `innerHTML`-д бүү өг.
- Шинэ хуудас: `js/views/<нэр>.js` (`export async function view(params)`) + шаардлагатай бол `js/features/<нэр>/<нэр>.js` (`init({ params, data })`) + `index.html` дахь `ROUTES`-д нэг мөр.
- Frontend нь backend-тэй зөвхөн `core/api.js`-ээр ярина; алдаа бүр `ApiError { code: network | timeout | http | bad_json, status, fields }`.
- Хөтөч дээр хадгалах зүйл (хадгалсан жор, миний жор, нэр) зөвхөн `core/me.js`-ээр; өөр tab өөрчилбөл бүх хуудас дагана.
- Ашиглагдахгүй код, CSS, текст, файлыг үлдээхгүй, нэмсэн даруйд цэвэрлэ.
- Performance: Lighthouse > 90 (одоогийн дүн RESULTS.md-д). Хүнд зүйлийг (WebGL бургер) хожуу ачаал, зураг lazy, шаардлагагүй JS бүү нэм. Хуудасны өгөгдөл router дээр `preload` хийгдэнэ.

**Backend**
- Cloudflare Worker + static assets (`frontend/`), бүх API `/api/*` дор (`assets.run_worker_first`). Backend нь frontend-ийн зөвхөн цэвэр модулийг (`core/recipe-rules.js`, `data/categories.js`) импортлоно.
- D1: schema, seed нь `db/migrations/*.sql` (хуучин migration-ийг бүү засварла, шинээр нэм). SQL үргэлж `prepare().bind()`.
- R2: private, Worker-ээр дамжуулж үзүүлнэ (`/api/media/:key`, 1 жил cache — key солигдохгүй). Upload: эхний байтаар нь зураг мөн эсэхийг шалгана (JPEG/PNG/WebP/AVIF), ≤5MB, санамсаргүй key; D1 бичилт амжилтгүй бол зургийг устгана.
- Бүх request-ийн оролтыг Worker дээр дахин шалга. KV, Durable Object одоогоор хэрэггүй — хэрэгтэй болох үед л нэм.

## API

| Method | Зам | Хариу |
|---|---|---|
| GET | `/api/recipes` | `{ recipes: [...] }` шинэ нь эхэндээ (орцгүй, хайлтад `keywords`-тэй) |
| GET | `/api/recipes/:id` | `{ recipe }` орц, алхамтай · 404 |
| POST | `/api/recipes` | `multipart/form-data`: `data` (JSON), `photo` (заавал биш) → 201 `{ recipe, ownerToken }` · 400 `fields` · 413 · 415 |
| DELETE | `/api/recipes/:id` | `x-owner-token` header → 204 · 403 · 404 |
| GET | `/api/media/:key` | R2-аас зураг |

Алдаа бүр нэг хэлбэртэй: `{ error: { code, message, fields? } }`.

## Хийгдээгүй зүйлс

- **Бүртгэл / нэвтрэлт.** Одоо "эзэмшигч" нь жор нэмсэн хөтөч: жор үүсэхэд серверээс нууц token ирж `localStorage`-д хадгалагдана, D1-д зөвхөн SHA-256 нь. Хөтчийн өгөгдлөө арилгавал жороо устгах эрхээ алдана. Нэвтрэлт нэмэхдээ `owner_hash`-ийг хэрэглэгчийн id-аар солино.
- **Үнэлгээ өгөх.** Анхны жорууд үнэлгээтэй, шинээр нэмсэн жор "Шинэ" гэж харагдана. Нэвтрэлтгүйгээр үнэлгээ өгөхийг нээвэл амархан хуурна, тиймээс нэвтрэлттэй хамт хийнэ.
- **Жор засах** (одоо зөвхөн устгах), спам/хэт олон хүсэлтээс хамгаалах (rate limit), зургийг жижигрүүлэх (одоо хэрэглэгчийн зураг хэвээрээ, ≤5MB).
- Хэрэглэгчийн нэмсэн жор нэг л хэлтэй (бичсэн хэлээрээ хоёр хэл дээр харагдана).
- Сайтын нэр (Амтат) эцэслэгдээгүй.

## Push хийхээсээ өмнө

1. `npm test` бүгд PASS, `npm run dev` ажиллуулаад console-д алдаа байхгүй эсэхийг хар.
2. mn / en, light / dark, 390px / 1440px дээр шалга.
3. Commit message: `feat:`, `fix:`, `style:`, `copy:`, `chore:` угтвартай, нэг өөрчлөлт — нэг commit.
4. Push хийхийн өмнө `git pull`.
