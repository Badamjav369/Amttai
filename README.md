# amttai — Өнөөдөр юу идэх вэ?

Завгүй залуус, оюутнуудад зориулсан хоолны жорын сайт: хурдан, хямд, олон төрлийн хоол. Хэрэглэгч жор үзэж, хадгалж, өөрөө жороо нэмнэ. Сайт хоёр хэлтэй (mn / en), light / dark загвартай.

**Төлөв:** 2-р шат — бүрэн ажиллагаатай. Frontend + Cloudflare Worker backend (D1 өгөгдөл, R2 зураг). Хуудас: нүүр, бүх жор, жорын дэлгэрэнгүй, жор нэмэх, хадгалсан, профайл. Бүртгэл (имэйл, Google), нэвтрэлтийн хамгаалалт, үнэлгээ, жор засах, мэдэгдэх (report), бүртгэл устгах бэлэн — үлдсэнийг доорх "Хийгдээгүй зүйлс"-ээс хар.

## Ажиллуулах

Node.js **22.13+** хэрэгтэй (`node:sqlite` ашигладаг). Build, dependency байхгүй (зөвхөн deploy-д `wrangler`).

```bash
npm run dev      # http://localhost:5173 — frontend + backend нэг port, нэг процесс, live reload
npm test         # node:test — дүрэм, шүүлтүүр, формат, API-г бүхэлд нь
npm run seed     # тест өгөгдлийг дахин оруулна (доор)
npm run lh       # Lighthouse-д зориулсан горим (brotli, cache, live reload-гүй)
```

`npm run dev` нь wrangler-гүйгээр backend-ийг ажиллуулна: D1-ийн оронд `.data/dev.sqlite` (эхлэхдээ `db/migrations/*.sql`-ийг дарааллаар нь нэг удаа хэрэгжүүлнэ), R2-ийн оронд `.data/media/` хавтас. Анхны 15 жор руу буцах бол `.data/`-г устгаад дахин асаа. Backend-ийн файл өөрчилбөл серверээ дахин асаана (frontend нь live reload).

Өөр port: `PORT=3000 npm run dev`. Хуудас бүрийн URL нь `index.html`-ийг буцаана; сайт нь single page: shell (side bar, header) нэг удаа зурагдаж, холбоос дарахад зөвхөн `<main>` солигдоно (`js/core/router.js`).

### Cloudflare руу анх удаа deploy хийх

```bash
npm install
npm run setup     # Cloudflare-д нэвтэрч, D1 (amttai-db), R2 (amttai-media)-г үүсгээд database_id-г wrangler.jsonc-д бичнэ
npm run deploy    # D1 schema (migration) → Worker. Дараагийн удаа зөвхөн үүнийг ажиллуулна
```

`npm run setup`-ыг дахин ажиллуулахад аюулгүй: байгаа зүйлийг дахин үүсгэхгүй. `.dev.vars`-д `GOOGLE_CLIENT_ID` байвал wrangler.jsonc руу хуулна. Тест өгөгдөл production-д орохгүй.

## UX: хэнд, юунд зориулсан бэ

- **Зорилго:** "Өнөөдөр юу идэх вэ?" гэдэг асуултад 1 минутад хариу олох, тэгээд жороо дагаж хийж дуусгах. Амжилтын хэмжүүр: нүүрээс жор нээх хүртэлх товшилт (≤2), жорыг дуусгах хувь, жор нэмэх форм дээрх алдаа.
- **Хэрэглэгч:** (1) хоол хийх гэж буй оюутан — цаг, үнэ, орц хамгийн чухал; (2) жороо хуваалцах хүн — формыг алдаагүй, хурдан бөглөх нь чухал.
- **Аялал:** өлсөв → хурдан/хямд жор шүүнэ → орц байгаа эсэхээ харна → хүний тоонд тааруулна → алхмаа тэмдэглэж хийнэ → таалагдвал хадгална.
- **Мэдээллийн ачаалал:** жорын хуудсанд шийдвэр гаргах 4 баримт (хугацаа, илчлэг, үнэ, үнэлгээ) хамгийн дээр; орц ба алхам зэрэгцээ.
- **Ой санамжийн ачаалал:** систем тооцоолно — хүний тоо солиход орц бүр дахин бодогдоно, алхам бүр тэмдэглэгдэж явц харагдана, жор нэмэх үед ✓/× жагсаалт юу дутууг хэлнэ, алдаа бүр яг тэр талбарын доор, дээд талд холбоостой жагсаалт.

## Бүтэц

```
frontend/index.html             ганц html: 4 css + router-ийг эхлүүлнэ
frontend/css/                   яг 4 файл, @layer-ээр: tokens-primitive → tokens-context → tokens-brand → app
frontend/js/views/              хуудас = async view(params) → { title, description, html, data }
frontend/js/features/<хуудас>/  хуудасны behavior: init({ params, data, signal })
frontend/js/components/         дахин ашиглах хэсэг (recipe-card, category-card, dialog, toast, search-bar …)
frontend/js/core/               router (ROUTES, navigate, fade), html (аюулгүй template), api, me (хадгалсан/миний жор), recipe-rules, filter, format, i18n, theme, site
frontend/js/data/               messages.js (бүх текст mn+en), categories.js (ангилал)
backend/                        Worker: index.js (router), recipes.js, media.js, slug.js, http.js
db/migrations/                  0001_init.sql (schema), 0002_seed.sql (хоосон: өгөгдөл `npm run seed`-ээр орно)
db/seed/                        users.json (8 хэрэглэгч, saved жагсаалт), recipes.json (22 жор: орц, алхам, үнэлгээ), photos/ (зургууд)
scripts/seed.mjs                тест өгөгдлийг DB-д, зургийг photo store-д (R2) оруулна
scripts/local-bindings.mjs      dev болон тестэд D1, R2-ийн орлох хувилбар
scripts/setup.mjs               Cloudflare-ийн D1, R2-г нэг удаа үүсгэнэ (`npm run setup`)
scripts/add-recipes.mjs         өөрийн жоруудыг (Images/recipes.json) зурагтай нь бүртгэл дээрээ нэмнэ (`npm run add-recipes`)
tests/                          node:test
dev.mjs  wrangler.jsonc
```

## Өгөгдлийн сан (D1, 8 хүснэгт)
```
users ──< sessions
  ├──< recipes ──< recipe_categories · ingredients · steps
  ├──< saved_recipes >── recipes
  ├──< follows >──────── users
  └──< ratings >──────── recipes
```
| Хүснэгт | Агуулга |
|---|---|
| `users` | id, name, email (давхцахгүй), password_hash (Google-ээр орсон бол хоосон), google_id, photo, media_key, created_at |
| `sessions` | id (cookie-ийн нууцын SHA-256), user_id, expires_at |
| `recipes` | id (slug), user_id, author, title_mn/en, tone, minutes, servings, kcal, photo, media_key, rating, rating_count |
| `recipe_categories` | recipe_id, category_id, position (0 = үндсэн ангилал) |
| `ingredients` | recipe_id, position, amount, unit, name_mn/en |
| `steps` | recipe_id, position, text_mn/en |
| `saved_recipes` | user_id, recipe_id, created_at |
| `ratings` | user_id, recipe_id, stars 1–5 (нэг хүн нэг жорыг нэг л удаа) |
| `follows` | follower_id, followee_id, created_at (нэг хүн нэг хүнийг нэг л удаа; өөрийгөө дагахгүй) |

`0003_accounts.sql` нь `users.google_id` нэмж, `recipes.owner_hash`-ийг хасна (жор нэмсэн account-д холбогдоно). `recipes.rating`/`rating_count`-ийг `ratings` дээрх trigger өөрөө шинэчилнэ. Жор, хэрэглэгч устахад дагалдах мөрүүд (`ON DELETE CASCADE`) хамт устна; хэрэглэгч устахад түүний жор үлдэнэ. Schema-г анх deploy хийхээс өмнө `0001_init.sql`-д шууд өөрчилсөн: хуучин `.data/` хавтсыг устгаад `npm run dev`-ийг дахин асаа.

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
- Жор (API-аас): `{ id, title: {mn,en}, author, tone, minutes, servings, kcal, ingredientCount, cats: [...], rating, photo, createdAt }`; дэлгэрэнгүйд нэмээд `ingredients: [{ amount, unit, name: {mn,en} }]`, `steps: [{mn,en}]`. `cats` нь `data/categories.js`-ийн id (шинэ ангилал нэмбэл `messages.js`-д `filter.<id>` хоёр хэлээр).
- Хүчинтэй жор гэж юу вэ гэдэг нь **ганц** газар: `core/recipe-rules.js`. Форм ч, Worker ч үүнийг ашиглана — дүрэм солих бол тэнд нэг л удаа.
- Зураг хэрэглэгчээс ирнэ: ямар ч хэмжээ, өнгөтэй байж болно (`object-fit: cover`). Зураггүй бол хүрээ харагдана. Бидний зураг: квадрат, ≤560px, WebP, `loading="lazy"`.
- Нүүр хуудсанд зөвхөн: hero, ангилал (→ `/recipes`), "Өнөөдрийн жор" (өдөр бүр хамгийн өндөр үнэлгээтэй 5-аас солигдоно), "Хурдан хийгдэх хоолнууд" (8), "Шинэ" (4). Нэг жор нүүрэнд хоёр удаа гарахгүй.

**Код**
- Framework, build, шинэ dependency нэмэхгүй. Native ESM, нэг файл нэг үүрэгтэй.
- Markup бүр `` html`…` `` (core/html.js)-ээр: доторх утга бүр автоматаар escape хийгдэнэ, тиймээс хэрэглэгчийн бичсэн текст хэзээ ч HTML болохгүй. Сайтын өөрийн SVG-г л `raw()`-оор оруулна. Энгийн template string-ийг `innerHTML`-д бүү өг.
- Шинэ хуудас: `js/views/<нэр>.js` (`export async function view(params)`) + шаардлагатай бол `js/features/<нэр>/<нэр>.js` (`init({ params, data, signal })`) + `core/router.js` дахь `ROUTES`-д нэг мөр.
- **Single page дүрэм:** хуудас солигдоход `<main>` л сольж, shell хэвээр үлдэнэ. Тиймээс `<main>`-ы гадна тавьсан бүхнийг (`window`/`document` listener, timer, `onMeChange`, observer, WebGL) `signal`-д холбож цэвэрлэ: `addEventListener(…, { signal })` эсвэл `signal.addEventListener("abort", …)`. Хуудас руу `location.href`-ээр биш `navigate(path)`-аар явна (`core/router.js`). Хэл солих нь л бүтэн reload хийнэ.
- Frontend нь backend-тэй зөвхөн `core/api.js`-ээр ярина; алдаа бүр `ApiError { code: network | timeout | http | bad_json, status, fields }`.
- Хэн нэвтэрсэн, хадгалсан жор, миний жор зөвхөн `core/me.js`-ээр (үнэн нь сервер дээр); өөр tab-д нэвтэрвэл/гарвал бүх хуудас дагана. Хуудас нэвтэрсэн эсэхээс хамаарах бол `account.user`-ийг шалга, нэвтрээгүй бол `signIn()` (components/sign-in.js) нээ.
- Ашиглагдахгүй код, CSS, текст, файлыг үлдээхгүй, нэмсэн даруйд цэвэрлэ.
- Performance: Lighthouse > 90. Хүнд зүйлийг (WebGL бургер) хожуу ачаал, зураг lazy, шаардлагагүй JS бүү нэм. Хуудасны өгөгдөл router дээр `preload` хийгдэж, холбоос дээр hover хийхэд өмнө нь татагдана.

**Backend**
- Cloudflare Worker + static assets (`frontend/`), бүх API `/api/*` дор (`assets.run_worker_first`). Backend нь frontend-ийн зөвхөн цэвэр модулийг (`core/recipe-rules.js`, `data/categories.js`) импортлоно.
- D1: schema, seed нь `db/migrations/*.sql` (хуучин migration-ийг бүү засварла, шинээр нэм). SQL үргэлж `prepare().bind()`.
- R2: private, Worker-ээр дамжуулж үзүүлнэ (`/api/media/:key`, 1 жил cache — key солигдохгүй). Upload: эхний байтаар нь зураг мөн эсэхийг шалгана (JPEG/PNG/WebP/AVIF), ≤5MB, санамсаргүй key; D1 бичилт амжилтгүй бол зургийг устгана.
- Нэвтрэлт `backend/auth.js`: нууц үг PBKDF2-SHA256, session нь HttpOnly cookie (D1-д зөвхөн SHA-256 нь), өөр сайтаас ирсэн POST-ыг `Origin`-оор татгалзана. Бүх request-ийн оролтыг Worker дээр дахин шалга. KV, Durable Object одоогоор хэрэггүй — хэрэгтэй болох үед л нэм.

## Google-ээр нэвтрэх (нэг удаа тохируулна)
1. Google Cloud Console → APIs & Services → Credentials → **OAuth client ID** (төрөл: Web application).
2. *Authorized redirect URIs*-д нэм: `http://localhost:5173/auth/google`, `https://amttai.badamjav070.workers.dev/auth/google` (домэйн холбосны дараа `https://<домэйн>/auth/google`). Товч дарахад хуудас Google руу шилжээд `/auth/google` руу буцна (`frontend/js/core/google.js`): popup, гуравдагч талын cookie хэрэггүй.
3. Гарсан Client ID-г **local**-д `.dev.vars` файлд (git-д орохгүй): `GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com`, **deploy**-д `wrangler.jsonc` дахь `vars.GOOGLE_CLIENT_ID`-д бич.
4. Client ID хоосон бол Google товч харагдахгүй, имэйлээр нэвтрэх хэвээр ажиллана.

## Жорын орчуулга (mn ↔ en)
Хэрэглэгч жороо нэг хэлээр бичнэ, нөгөө хэл рүү автоматаар орчуулагдана: `backend/translate.js`, Workers AI (`wrangler.jsonc` `"ai"`, загвар `@cf/google/gemma-4-26b-a4b-it`). Нэр, орц, алхмыг нэг дор орчуулна. Кирилл үсэг давамгайлбал монголоор бичсэн гэж үзээд англи руу, эсрэгээрээ бол монгол руу.
- Жор нэмэх, засах хариу орчуулгыг хүлээхгүй (`ctx.waitUntil`). Орчуулга бүтэлгүйтвэл жор бичсэн хэлээрээ хоёр талд харагдсаар байна.
- Жор засах формд дэлгэц дээрх хэлээрх текст гарна, хадгалахад дахин орчуулна.
- **local** (`npm run dev`): `.dev.vars`-д `CLOUDFLARE_ACCOUNT_ID=…`, `CLOUDFLARE_API_TOKEN=…` ("Workers AI: Read" эрхтэй token) байвал орчуулна, үгүй бол орчуулахгүй.
- **production**: тохиргоо хэрэггүй (Workers AI өдөрт үнэгүй хэмжээтэй).
- Өмнө нэмэгдсэн жорыг орчуулах бол засаад дахин хадгална.

## Имэйл (баталгаажуулах, нууц үг сэргээх)
`backend/mail.js` орчноос нь хамаарч илгээнэ:
- **local** (`npm run dev`): тохиргоо хэрэггүй. Имэйл явуулахгүй, холбоосыг **терминал дээр** `[mail] to …` гэж хэвлэнэ, түүнийг browser-т нээнэ.
- **production**: Resend тохируулаагүй бол имэйл явахгүй, хэрэглэгч имэйлээ баталгаажуулж чадахгүй (жор нэмэх боломжгүй).
- тест: `env.MAIL_OUTBOX = []` массивт орно.

Имэйл бүр энгийн текст, HTML (улбар товчтой) хоёр хувилбартай, хэрэглэгчийн хэлээр явна. Холбоос `SITE_URL`-аар эхэлнэ (хоосон бол хүсэлт ирсэн хаягаар).

**Домэйн холбосны дараа (нэг удаа):**
1. Cloudflare dashboard → Workers → amttai → Settings → Domains → домэйнээ (жишээ нь `amttai.mn`) нэмнэ.
2. [Resend](https://resend.com)-д бүртгүүлээд Domains → Add domain → домэйнээ оруулна. Гарсан DNS бичлэгүүдийг (MX, SPF TXT, DKIM TXT) Cloudflare DNS-д нэмнэ (Resend-ийн "Auto configure" Cloudflare-д шууд нэмж чадна). Resend дээр "Verified" болтол хүлээнэ.
3. Resend → API Keys → "Sending access" key үүсгээд: `npx wrangler secret put RESEND_API_KEY`
4. `wrangler.jsonc` `vars`: `"SITE_URL": "https://amttai.mn"`, `"MAIL_FROM": "amttai <no-reply@amttai.mn>"`
5. `npm run deploy`. Шинэ бүртгэл үүсгээд имэйл ирж байгааг шалгана.

## VIP ба Онцлох (төлбөртэй байр)
Жор нэмэх үед (эсвэл жорын хуудасны "VIP / Онцлох" товчоор) хэрэглэгч байраа сонгож төлнө. Үнэ, хоног нь нэг газар: `frontend/js/core/promo.js` (`PLANS`, `SPOTLIGHT_SLOTS`). Сервер өөрөө үнийг тогтооно, браузераас авахгүй.
- **VIP** (илүү үнэтэй, алтлаг): нүүр хуудасны баруун дээд карт + жагсаалтын хамгийн эхний байр, хайлт юу ч байсан. Нэгэн зэрэг `SPOTLIGHT_SLOTS` (3) хүртэл, олон бол өдөр тутам ээлжилнэ. D1-д `promo='spotlight'`.
- **Онцлох** (улбар): жагсаалтад VIP-ийн шууд дараа, бүгд нь, хайлт, ангилалд тохирвол. Нэгэн зэрэг `FEATURED_SLOTS` (8) хүртэл. Нүүр хуудсанд 4 хүртэл. Олон бол цаг тутам ээлжилнэ. D1-д `promo='vip'`.
- Хугацаа дуусмагц жор автоматаар ердийн болно. Үүнтэй адил төрлийн байраа дахин авбал хугацаа нэмэгдэнэ.

Төлбөр: `backend/orders.js`, `backend/qpay.js`.
- **local** (`npm run dev`): `PAY_MODE=test` тул "Төлөх" товч шууд төлсөнд тооцно (туршилт). `PAY_MODE`-ыг production дээр бүү тавь.
- **QPay**: захиалга бүрт QPay invoice үүсгэнэ. Цонхонд QR (компьютер), банкны аппын холбоосууд (утас) гарна. Цонх нээлттэй байх хооронд 4 секунд тутам төлбөрийг шалгана. QPay төлбөрийн дараа `/api/pay/qpay?order=…` руу callback илгээнэ. Callback гарын үсэггүй тул сервер QPay-ээс өөрөө асууж (`/v2/payment/check`), бүтэн дүн орсон бол л байрыг идэвхжүүлнэ.
- QPay-тэй гэрээ хийсний дараа авах 3 зүйл: username, password, invoice code. Тохируулах нь:
  ```
  npx wrangler secret put QPAY_USERNAME
  npx wrangler secret put QPAY_PASSWORD
  ```
  `wrangler.jsonc` `vars`: `"QPAY_INVOICE_CODE": "…"`, `"SITE_URL": "https://amttai.mn"` (callback-д). Эхлээд туршихдаа `"QPAY_BASE_URL": "https://merchant-sandbox.qpay.mn"`, бодит төлбөрт хоосон үлдээнэ. Дараа нь `npm run deploy`.
- Local-д QPay турших бол `.dev.vars`-д `PAY_MODE`-гүйгээр `QPAY_USERNAME`, `QPAY_PASSWORD`, `QPAY_INVOICE_CODE`, `QPAY_BASE_URL` бичнэ (callback local руу ирэхгүй, цонхны шалгалт ажиллана). `npm run dev` нь `PAY_MODE=test`-ийг өөрөө тавьдаг тул `.dev.vars`-д `PAY_MODE=` (хоосон) нэмнэ.

Гараар тавих бол (төлбөр авсны дараа; `promo_until` нь UTC, `Z`-тэй):
```
npx wrangler d1 execute amttai-db --remote --command "UPDATE recipes SET promo='spotlight', promo_until=strftime('%Y-%m-%dT%H:%M:%fZ','now','+3 days') WHERE id='…'"
# Онцлох: promo='vip'  (VIP нь promo='spotlight')     цуцлах: UPDATE recipes SET promo=NULL, promo_until=NULL WHERE id='…'
```
Захиалгууд: `SELECT * FROM orders ORDER BY created_at DESC LIMIT 50`. Local-д `npm run seed` нь 1 VIP, 4 Онцлох-той туршилтын өгөгдөл оруулна.

## Мэдэгдсэн жорууд (report)
Админ UI байхгүй, D1-ээс шууд уншина:
```bash
npx wrangler d1 execute amttai-db --remote --command "SELECT r.recipe_id, r.reason, r.note, r.created_at, c.title_mn FROM reports r JOIN recipes c ON c.id = r.recipe_id ORDER BY r.created_at DESC LIMIT 50"
```
Жорыг устгахдаа `DELETE FROM recipes WHERE id = '…'` (орц, алхам, үнэлгээ, report хамт устна).

## API

| Method | Зам | Хариу |
|---|---|---|
| GET | `/api/recipes` | `{ recipes: [...] }` шинэ нь эхэндээ (орцгүй, хайлтад `keywords`-тэй) |
| GET | `/api/recipes/:id` | `{ recipe }` орц, алхамтай · 404 |
| POST | `/api/recipes` | **нэвтэрсэн хүн**: `multipart/form-data`: `data` (JSON), `photo` (заавал биш) → 201 `{ recipe }` · 400 `fields` · 401 · 413 · 415 |
| PUT | `/api/recipes/:id` | зөвхөн өөрийн жор: нэмэхтэй адил `multipart` (зураг хэвээр үлдэнэ; шинэ `photo` солино; `removePhoto=1` авна) → 200 `{ recipe }` · 400 · 401 · 403 · 404 |
| PUT / DELETE | `/api/recipes/:id/rating` | `{ stars: 1–5 }` / үнэлгээгээ авах → `{ rating, ratingCount, myRating }` · 400 · 401 · 403 `own_recipe`. `GET /api/recipes/:id` нэвтэрсэн хүнд `myRating` өгнө |
| POST | `/api/recipes/:id/report` | `{ reason: spam\|offensive\|wrong\|copied\|other, note? ≤300 }` → 201 · нэг хүн нэг жорыг нэг л удаа (дахин илгээвэл өөрчилнө) · 400 · 401 · 429 |
| GET | `/api/people/:id` | хүний нийтийн хуудас: `{ person: { name, photo, recipeCount, followerCount, following }, recipes }` (имэйл харагдахгүй) · 404 |
| PUT, DELETE | `/api/follow/:id` | дагах / дагахаа болих → 204 · 400 (өөрийгөө) · 401 · 404 · 429 |
| GET | `/api/following` | миний дагсан хүмүүс, шинэ нь эхэнд: `{ people: [{ id, name, photo, recipeCount }] }` · 401 |
| POST | `/api/recipes/:id/order` | `{ plan: vip\|spotlight }` (зөвхөн эзэн) → `{ order, pay: qpay\|test, invoice? }` 201 · 400 · 401 · 403 · 409 (`already_featured`, `full`) · 429 · 501 · 502 |
| POST | `/api/orders/:id/pay` | test: төлсөнд тооцно · QPay: төлсөн эсэхийг QPay-ээс асууна → `{ order }` (status pending \| paid) · 401 · 403 · 404 · 501 · 502 |
| GET/POST | `/api/pay/qpay?order=` | QPay-ийн callback: QPay-ээс асууж шалгана → `{ order }` · 404 · 502 |
| DELETE | `/api/recipes/:id` | зөвхөн өөрийн жор → 204 · 401 · 403 · 404 |
| GET | `/api/me` | `{ user \| null, saved: [id], mine: [id], following: [userId], googleClientId }` |
| DELETE | `/api/me` | бүртгэл устгах: `{ current }` (нууц үг) эсвэл Google бүртгэлд `{ email }` → 204. Session, хадгалсан, үнэлгээ, профайл зураг устна; нэмсэн жорууд нэргүй үлдэнэ · 400 · 401 |
| PATCH | `/api/me` | `{ name }` → шинэ `me` (өөрийн жорын author нэр дагана) · 400 · 401 |
| POST | `/api/me/password` | `{ current, next }` → шинэ `me` + шинэ cookie, бусад session дуусна · 400 (`fields.current = wrong`) · 401 |
| PUT / DELETE | `/api/me/photo` | multipart `photo` (JPEG/PNG/WebP/AVIF, ≤ 5 MB) / устгах → шинэ `me` · 413 · 415 · 401 |
| POST | `/api/auth/register` | `{ name, email, password }` → 201 `me` + session cookie, баталгаажуулах холбоос имэйлээр · 400 `fields` · 409 `email_taken` · 429 |
| POST | `/api/auth/login` | `{ email, password }` → 200 `me` · 401 · 429 `too_many` (нэг имэйлд 5, нэг IP-с 30 буруу оролдлого → 15 минут түгжинэ, `Retry-After`) |
| POST | `/api/auth/forgot` | `{ email }` → 200 (имэйл бүртгэлтэй эсэхээс үл хамаарч ижил хариу) · 429 (имэйлд 3, IP-д 10 / цаг) |
| POST | `/api/auth/reset` | `{ token, password }` → 200 `me` + шинэ cookie, бүх session дуусна · 400 `bad_link` / `fields.password` |
| POST | `/api/auth/verify` | `{ token }` → 200 · 400 `bad_link` (холбоос 24 цаг, нэг удаа) |
| POST | `/api/auth/resend` | нэвтэрсэн хүн, шинэ баталгаажуулах холбоос → 200 `{ sent }` · 401 · 429 (3 / цаг) |
| POST | `/api/auth/google` | `{ credential }` (Google ID token) → 200 `me` · 401 |
| POST | `/api/auth/logout` | → 204 |
| PUT / DELETE | `/api/saved/:recipeId` | нэвтэрсэн хүний хадгалсан жор нэмэх / хасах → 204 · 401 · 404 |
| GET | `/api/media/:key` | R2-аас зураг |

Имэйл баталгаажаагүй хүн `POST /api/recipes`-д 403 `email_unverified` авна (Google-ээр орсон, эсвэл урьд бүртгүүлсэн хүн баталгаажсан гэж тооцогдоно). `me.user.verified` байна.

Алдаа бүр нэг хэлбэртэй: `{ error: { code, message, fields? } }`.

## Хийгдээгүй зүйлс

- Зургийг жижигрүүлэх (одоо хэрэглэгчийн зураг хэвээрээ, ≤5MB), жорын жагсаалт 500-аас хэтрэхэд хуудаслалт.

## Push хийхээсээ өмнө

1. `npm test` бүгд PASS, `npm run dev` ажиллуулаад console-д алдаа байхгүй эсэхийг хар.
2. mn / en, light / dark, 390px / 1440px дээр шалга.
3. Commit message: `feat:`, `fix:`, `style:`, `copy:`, `chore:` угтвартай, нэг өөрчлөлт — нэг commit.
4. Push хийхийн өмнө `git pull`.

## Өөрийн жоруудыг terminal-аас нэмэх
`Images/recipes.json` (git-д орохгүй) дахь жорууд, зурагтай нь, таны бүртгэл дээр нэмэгдэнэ (монгол, англи хоёр хэлээр, жор нэмэх формын дүрмээр шалгана). Ижил монгол нэртэй жор аль хэдийн байвал дахин нэмэхгүй, зөвхөн танилцуулгыг (`about`) нь бөглөнө эсвэл шинэчилнэ. Төгсгөлд танилцуулгагүй үлдсэн жоруудыг нэрээр нь гаргана.
```
npm run add-recipes -- --email you@gmail.com            # бодит сайт (wrangler-ээр D1, R2)
npm run add-recipes -- --email you@gmail.com --local    # local сайт (`npm run dev`-ийг эхлээд зогсооно)
```
Бүртгэл тухайн сайт дээр урьдчилан байх ёстой (нэг удаа нэвтэрнэ).
Товч танилцуулга заавал биш: жор дээр `"about": {"mn": "…", "en": "…"}` нэмбэл жорын хуудсанд нэрийн доор гарна (монголоор 10–300 тэмдэгт).

## Тест өгөгдөл

`db/seed/` дахь өгөгдөл нь static файл биш, DB-д жирийн хэрэглэгчийн нэмсэн мэт орно: хэрэглэгч (нууц үгтэй), жор, орц, алхам, ангилал, үнэлгээ, хадгалсан жагсаалт; зураг нь photo store (R2, local-д `.data/media`)-д орж жор нь `/api/media/…` хаягаар заана.

- `npm run dev` нь DB-д жор байхгүй үед (анхны ажиллуулалт) өөрөө оруулна. Одоо байгаа DB-г шинэчлэх: `npm run seed` (server-ээ зогсоогоод).
- `npm run seed` нь өмнөх тест өгөгдлийг (email-ээр нь хэрэглэгч, id-аар нь жор) солино. Жинхэнэ хэрэглэгчийн account, жорыг хөндөхгүй. Тест жор дээрх хадгалалт, үнэлгээ нь жортой хамт шинэчлэгдэнэ.
- Тест хэрэглэгчид: `bolormaa`, `ganzorig`, `oyunaa`, `temuulen`, `nomin`, `ankhbayar`, `zolzaya`, `munkhjin` + `@amttai.test`. Нууц үг бүгдэд `Amttai123`.
- Цолын туршилт: `pineapple@`, `pineapple2@`, `pineapple3@`, `pineapple4@` (Хан боргоцой: эхний 3 нь шилдгийн тамгатай, 4 дэх нь энгийн хүрээтэй), `mango@` (Сарангэрэл, Манго), `grape@` (Батбаяр, Усан үзэм), `cherry@` (Энхтуяа, Интоор), `strawberry@` (Төмөр, Гүзээлзгэнэ), `seed@` (Мөнхзул, цолгүй), `mixed@amttai.test` (Хосоо, заримыг нь түгжээтэй) — нууц үг `Amttai123`. 340 дагагч `fanNNN@amttai.test`. Өгөгдлийг `scripts/showcase.mjs` үүсгэнэ (жорын зураг давтагдана, нийт 227 жор). `npm run seed -- --owner таны@имэйл` хийвэл таны account Хан боргоцой цолтой 1-р байранд гарна.
- Өөрийн account-д хамгийн дээд цолыг (Хан боргоцой, achievement бүгд дээд шатандаа) өгөх: `npm run seed -- --owner <таны email>`. Нууц үг, өөрийн жорууд чинь хэвээр үлдэнэ.
- Өмнөх seed-ийн тест account (`@amttai.test`) seed бүрт цэвэрлэгдэнэ.
- Жор нэмэх: `db/seed/recipes.json`-д нэмж, зургийг `db/seed/photos/`-д хийнэ.
