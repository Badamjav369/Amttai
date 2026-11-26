# Амтат (Amtat) — Өнөөдөр юу идэх вэ?

Завгүй залуус, оюутнуудад зориулсан хоолны жорын сайт: хурдан, хямд, олон төрлийн хоол. Хэрэглэгч жор үзэж, өөрөө жороо нэмнэ. Сайт хоёр хэлтэй (mn / en), light / dark загвартай.

**Төлөв:** 1-р шат — зөвхөн frontend дизайн. Backend, db одоогоор байхгүй, өгөгдөл нь `frontend/js/data/` дотор түр бичигдсэн.

## Ажиллуулах

Node.js 20+ хэрэгтэй. Сайт нь build-гүй, dependency-гүй (зөвхөн deploy-д `wrangler`).

```bash
npm run dev      # http://localhost:5173 — frontend + (дараа нь) backend нэг port, live reload
npm run lh       # Lighthouse-д зориулсан горим (brotli, cache, live reload-гүй). Chrome-оор шалгана
npm install && npm run deploy   # Cloudflare руу
```

Өөр port: `PORT=3000 npm run dev`. Хуудас бүрийн URL нь `index.html`-ийг буцаана, хуудсыг browser доторх router зурна.

## Бүтэц

```
frontend/index.html          ганц html: 4 css + router (ROUTES). URL-аар view сонгоно
frontend/css/                яг 4 файл: tokens-primitive → tokens-context → tokens-brand → app
frontend/js/views/           хуудас = markup + meta (home, recipes, not-found)
frontend/js/features/<хуудас>/  хуудасны behavior (шүүлтүүр, хадгалах, WebGL бургер)
frontend/js/components/      дахин ашиглах хэсэг (recipe-card, category-card, search-bar, side-nav …)
frontend/js/core/            i18n (t, tr, lang), theme, site (нэр, жил)
frontend/js/data/            messages.js (бүх текст mn+en), recipes.js (түр өгөгдөл)
frontend/assets/recipes/     жорын зураг (<id>.webp)
dev.mjs  wrangler.jsonc  backend/  db/migrations/
```

Дэлгэрэнгүй: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Хөгжүүлэхдээ заавал барих дүрэм

Хүн болон AI хоёуланд хамаарна. Өөрчлөлт хийхээсээ өмнө уншаарай.

**Дизайн ба CSS**
- CSS нь 4 файлаас хэтрэхгүй. Төстэй дизайн нэг class хуваалцана (`.btn`, `.icon-btn`, `.chip`, `.tile`, `.orb`, `.lift`, `.recipe-card`, `.recipe-grid`, `.section-head`). Шинэ дизайн хийхээсээ өмнө байгаа class-аа дахин ашиглаж болох эсэхийг хар.
- Өнгө, радиус, сүүдрийг хатуу бичихгүй, token ашигла: `var(--radius-btn | -ctrl | -chip | -1…4)`, `--glass-*`, `--surface-*`, `--orange-*`. Тэмдэглэгээ: `[data-theme="light|dark"]` нь `<html>` дээр.
- Хоолны өнгөт хэсэг `data-tone="peach|sage|butter|berry|sky|lavender"`-оор солигдоно (`--panel-bg`, `--tile-bg`).
- Glass (`backdrop-filter`) өгөхдөө хэмжээтэй: олон давхарласан blur Lighthouse-ийг бууруулна.
- Breakpoint: утас ≤699px, tablet ≤899px, том дэлгэц ≥1180px. Шинэ UI-г 390px ба 1440px дээр заавал шалга.
- Кард бүр **ижил хэмжээтэй** (`aspect-ratio`), дотор агуулга нэмэгдэхэд өөрчлөгдөхгүй. Товчнууд зөвхөн hover (утсан дээр товших)-д гарна, байршил хөдлөхгүй.

**Текст ба хэл**
- UI-ийн бүх текст `data/messages.js`-д **mn болон en хоёуланд** нэмэгдэнэ; кодод `t("key")`, жорын нэр зэрэг хос утгыг `tr({ mn, en })`-ээр авна. Текстийг HTML дотор шууд бичихгүй.
- Энгийн, түгээмэл нэр томъёог орчуулахгүй, англиар үлдээ (CV, UI, Add recipe гэх мэт).
- Монгол фонт нь Ө, Ү үсэгтэй байх ёстой (одоо Nunito).
- UI дотор "хэрхэн ажилладаг" гэсэн тайлбар, процессын текст бүү нэм. Нэг дэлгэц дээр ижил мэдээллийг хоёр газар бүү давтаж харуул.

**Өгөгдөл ба жор**
- Жор: `{ id, title: {mn,en}, tone, minutes, kcal, cost: "cheap"|"mid", cats: [...], rating, photo: "/assets/recipes/<id>.webp" }`. `cats` нь `CATEGORIES`-ийн id (шинэ ангилал нэмбэл `messages.js`-д `filter.<id>` хоёр хэлээр).
- Зураг хэрэглэгчээс ирнэ: ямар ч хэмжээ, өнгөтэй байж болно (`object-fit: cover`). Зураггүй бол хүрээ харагдана. Бидний зураг: квадрат, ≤560px, WebP, `loading="lazy"`.
- Нүүр хуудсанд зөвхөн: hero, "Өнөөдрийн жор" (өдөр бүр хамгийн өндөр үнэлгээтэй хоолоос солигдоно), "Хурдан хийгдэх хоолнууд" (8), "Шинэ" (4). Хайлт, ангилал нь `/recipes` руу шилжиж, бүх шүүлт тэнд хийгдэнэ.

**Код**
- Framework, build, шинэ dependency нэмэхгүй. Native ESM, нэг файл нэг үүрэгтэй.
- Шинэ хуудас: `js/views/<нэр>.js` (markup + `meta`) + шаардлагатай бол `js/features/<нэр>/<нэр>.js` (`init()`) + `index.html` дахь `ROUTES`-д нэг мөр.
- Ашиглагдахгүй код, CSS, текст, файлыг үлдээхгүй, нэмсэн даруйд цэвэрлэ.
- Performance: Lighthouse > 90. Хүнд зүйлийг (WebGL бургер) хожуу ачаал, зураг lazy, шаардлагагүй JS бүү нэм.

**Backend (дараагийн шат)**
- Cloudflare Worker + static assets (`frontend/`), бүх API `/api/*` дор (`assets.run_worker_first: ["/api/*"]`). Frontend зөвхөн `/api/*`-аар ярина.
- D1: schema, seed нь `db/migrations/*.sql`. R2: private, Worker-ээр дамжуулж үзүүлнэ (`/api/media/:key`), upload шалгана (зураг, ≤5MB, санамсаргүй key). KV: ховор өөрчлөгддөг config-д л. Бүх request-ийн оролтыг Worker дээр шалга. Хэрэгтэй зүйлээ л нэм.

## Хийгдээгүй зүйлс

- Хуудас: `/recipe/<id>` (жорын дэлгэрэнгүй), `/recipe/new` (жор нэмэх), `/saved`, `/profile` — одоогоор "хуудас олдсонгүй" гарна.
- Хадгалах товч нь зөвхөн хуудсан дотор ажиллана (хадгалагдахгүй). Backend, нэвтрэлт байхгүй.
- Сайтын нэр (Амтат) эцэслэгдээгүй.

## Push хийхээсээ өмнө

1. `npm run dev` ажиллуулаад console-д алдаа байхгүй эсэхийг хар.
2. mn / en, light / dark, 390px / 1440px дээр шалга.
3. Commit message: `feat:`, `fix:`, `style:`, `copy:`, `chore:` угтвартай, нэг өөрчлөлт — нэг commit.
4. Push хийхийн өмнө `git pull`.
