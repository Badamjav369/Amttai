// Add-recipe behavior (and the same form for changing one of your recipes: it starts filled in, keeps no draft, and
// the picture it already has stays until you take it away or choose another).
//   · what you type is kept as a draft in this browser (not the photo), so a reload or a closed tab loses nothing (silently)
//   · a chosen photo is cropped in a small window first; only the cropped picture is kept and sent
//   · the card preview and the ✓/× list follow every key press
//   · on send, the same rules as the server (core/recipe-rules.js) mark every field that needs fixing, with a
//     list at the top that links to each; after that first try the marks update as you fix them
//   · while sending, the button is busy and cannot be pressed twice; server answers are shown the same way
import { t, tr } from "../../core/i18n.js";
import { html } from "../../core/html.js";
import { validateRecipe, checkPhoto, LIMITS, PHOTO_TYPES } from "../../core/recipe-rules.js";
import { toneOf } from "../../data/categories.js";
import { createRecipe, updateRecipe, getRecipes } from "../../core/api.js";
import { unlockedBy, achievementsOf, remember } from "../../core/achievements.js";
import { account, mine } from "../../core/me.js";
import { icon } from "../../components/icons.js";
import { recipeCard } from "../../components/recipe-card.js";
import { toast } from "../../components/toast.js";
import { celebrate } from "../../components/achievement-win.js";
import { navigate } from "../../core/router.js";
import { signIn } from "../../components/sign-in.js";
import { confirmDialog } from "../../components/dialog.js";
import { cropPhoto } from "../../components/crop-dialog.js";
import { ingredientRow, stepRow } from "../../views/recipe-new.js";

const DRAFT_KEY = "draft";
const LIMIT_OF = { title: "title", about: "about", minutes: "minutes", servings: "servings", kcal: "kcal", cats: "cats", ingredients: "ingredients", steps: "steps" };

export function init({ signal, data }) {
  const edit = data?.edit ?? null;
  const form = document.querySelector(".compose__form");
  const lists = { ingredients: form.querySelector('[data-rows="ingredients"]'), steps: form.querySelector('[data-rows="steps"]') };
  const summary = form.querySelector("[data-summary]");
  const submit = form.querySelector("[data-submit]");
  const preview = document.querySelector("[data-preview]");
  const ready = document.querySelector("[data-ready]");
  const drop = form.querySelector(".dropzone");
  const photoInput = form.querySelector("#f-photo");
  const photoImg = form.querySelector(".dropzone__preview");
  const photoRemove = form.querySelector("[data-photo-remove]");
  // form.elements, not form.title: a <form> already has a "title" property of its own
  const field = (name) => form.elements.namedItem(name);
  let photo = null;
  let photoURL = null;
  let old = edit?.photo ?? null; // the picture the recipe has now (editing); null once it is taken away
  let tried = false;
  let sending = false;

  // ---------- reading the form ----------
  const rows = (kind) => [...lists[kind].querySelectorAll("[data-row]")];
  const place = () => form.elements.plan?.value || ""; // "", "vip" or "spotlight" (only when adding)
  const collect = () => ({
    title: field("title").value,
    about: field("about").value,
    minutes: field("minutes").value,
    servings: field("servings").value,
    kcal: field("kcal").value,
    cats: [...form.querySelectorAll('[name="cats"]:checked')].map((c) => c.value),
    ingredients: rows("ingredients").map((r) => ({ amount: r.querySelector('[name="amount"]').value, unit: r.querySelector('[name="unit"]').value, name: r.querySelector('[name="ingredient"]').value })),
    steps: rows("steps").map((r) => r.querySelector('[name="step"]').value),
  });

  // rows are numbered 1…n; their ids let the error list link straight to them
  const renumber = (kind) => {
    rows(kind).forEach((row, i) => {
      const n = i + 1;
      const first = row.querySelector("input, textarea");
      first.id = `f-${kind}-${i}`;
      const num = row.querySelector(".row__num");
      if (num) num.textContent = n;
      for (const el of row.querySelectorAll("[aria-label]")) el.setAttribute("aria-label", el.getAttribute("aria-label").replace(/\d+$/, n));
      row.querySelector("[data-remove]").disabled = rows(kind).length === 1;
    });
  };
  // a step box is one line until the text needs more
  const grow = (el) => {
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  };
  const growAll = () => lists.steps.querySelectorAll(".row__text").forEach(grow);
  const addRow = (kind, value, focus = false) => {
    const n = rows(kind).length + 1;
    lists[kind].insertAdjacentHTML("beforeend", String(kind === "ingredients" ? ingredientRow(n, value) : stepRow(n, value)));
    renumber(kind);
    if (kind === "steps") grow(lists.steps.lastElementChild.querySelector("textarea"));
    if (focus) lists[kind].lastElementChild.querySelector("input, textarea").focus();
  };

  // ---------- errors ----------
  const message = (key, code) => {
    const base = key.split(".")[0];
    const limit = LIMITS[key.includes(".") ? (base === "steps" ? "step" : "ingredientName") : LIMIT_OF[base]] ?? [];
    if (code === "photo_type" || code === "photo_size") return t(`err.${code}`);
    if (code === "invalid" && base === "ingredients") return t("err.amount");
    return t(`err.${code}`).replace("{min}", limit[0]).replace("{max}", limit[1]);
  };
  const label = (key) => {
    const [base, i] = key.split(".");
    if (i != null) return `${t(base === "steps" ? "form.step" : "form.ingredient")} ${Number(i) + 1}`;
    return t(`label.${base}`);
  };
  const clearErrors = () => {
    for (const p of form.querySelectorAll(".field__error")) p.hidden = true;
    for (const el of form.querySelectorAll("[aria-invalid]")) el.removeAttribute("aria-invalid");
  };
  const showErrors = (errors) => {
    clearErrors();
    for (const [key, code] of Object.entries(errors)) {
      const [base, i] = key.split(".");
      const host = i != null ? rows(base)[Number(i)] : form.querySelector(`[data-field="${base}"]`);
      if (!host) continue;
      const out = i != null ? host.querySelector(".row__error") : host.querySelector(`#f-${base}-error`) ?? host.querySelector(".field__error");
      out.textContent = message(key, code);
      out.hidden = false;
      for (const el of host.querySelectorAll("input:not([type=checkbox]):not([type=radio]), textarea, select")) el.setAttribute("aria-invalid", "true");
    }
  };
  const showSummary = (title, errors = {}) => {
    summary.querySelector("[data-summary-title]").textContent = title;
    summary.querySelector("ul").innerHTML = html`${Object.entries(errors).map(([key, code]) => {
      const [base, i] = key.split(".");
      const target = i != null ? `f-${base}-${i}` : base === "cats" ? `f-${base}-error` : `f-${base}`;
      return html`<li><a href="#${target}" data-jump="${target}">${label(key)}: ${message(key, code)}</a></li>`;
    })}`;
    summary.hidden = false;
  };
  summary.addEventListener("click", (e) => {
    const a = e.target.closest("[data-jump]");
    if (!a) return;
    e.preventDefault();
    const el = document.getElementById(a.dataset.jump);
    const focusable = el?.matches("input, textarea, select") ? el : el?.closest("[data-field]")?.querySelector("input");
    focusable?.focus();
    el?.scrollIntoView({ block: "center" });
  });
  const check = () => {
    const result = validateRecipe(collect());
    const errors = result.ok ? {} : { ...result.errors };
    const photoError = checkPhoto(photo);
    if (photoError) errors.photo = photoError;
    return errors;
  };

  // ---------- preview and the ✓/× list ----------
  let frame = 0;
  const refresh = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const d = collect();
      const cats = d.cats.length ? d.cats : ["lunch"];
      const fake = {
        id: "preview",
        title: { mn: d.title.trim() || t("new.untitled"), en: d.title.trim() || t("new.untitled") },
        tone: toneOf(cats[0]),
        minutes: Number(d.minutes) || "–",
        kcal: d.kcal ? Number(d.kcal) : null,
        ingredientCount: d.ingredients.filter((i) => i.name.trim()).length,
        cats,
        rating: null,
        promo: place() || null,
        photo: photoURL ?? old,
      };
      preview.innerHTML = recipeCard(fake, { lazy: false });
      const ings = d.ingredients.filter((i) => i.name.trim()).length;
      const steps = d.steps.filter((s) => s.trim()).length;
      const items = [
        [Boolean(d.title.trim()), t("label.title"), d.title.trim() || "—"],
        [photo ? true : null, t("label.photo"), photo ? t("ready.yes") : t("form.optional")],
        [d.about.trim() ? true : null, t("label.about"), d.about.trim() ? t("ready.yes") : t("form.optional")],
        [Boolean(d.minutes), t("label.minutes"), d.minutes ? `${d.minutes} ${t("unit.min")}` : "—"],
        [Boolean(d.servings), t("label.servings"), d.servings ? `${d.servings} ${t("unit.people")}` : "—"],
        [d.cats.length > 0 && d.cats.length <= LIMITS.cats[1], t("label.cats"), `${d.cats.length}/${LIMITS.cats[1]}`],
        [ings > 0, t("label.ingredients"), String(ings)],
        [steps > 0, t("label.steps"), String(steps)],
      ];
      ready.innerHTML = html`${items.map(
        ([ok, name, value]) =>
          html`<li class="readiness__item ${ok === null ? "is-optional" : ok ? "is-ok" : "is-missing"}"><span class="readiness__mark">${icon(ok === false ? "close" : "check")}<span class="sr-only">${ok === false ? t("ready.no") : t("ready.yes")}</span></span><span class="readiness__name">${name}</span><span class="readiness__value">${value}</span></li>`,
      )}`;
    });
  };

  // ---------- draft ----------
  let draftTimer;
  const saveDraft = () => {
    clearTimeout(draftTimer);
    if (edit) return;
    draftTimer = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(collect()));
      } catch {}
    }, 400);
  };
  const dropDraft = () => {
    clearTimeout(draftTimer);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
  };
  const fill = (d) => {
    for (const name of ["title", "about", "minutes", "servings", "kcal"]) if (d[name] != null) field(name).value = d[name];
    for (const c of form.querySelectorAll('[name="cats"]')) c.checked = (d.cats ?? []).includes(c.value);
    for (const kind of ["ingredients", "steps"]) {
      const list = (d[kind] ?? []).filter((v) => (kind === "steps" ? String(v).trim() : v?.name?.trim() || v?.amount));
      lists[kind].innerHTML = "";
      const start = kind === "ingredients" ? 3 : 2;
      for (let i = 0; i < Math.max(list.length, start); i++) addRow(kind, list[i]);
    }
  };
  if (edit) {
    // in the language on screen (the other side is a translation; saving translates again — backend/translate.js)
    fill({
      title: tr(edit.title),
      about: edit.about ? tr(edit.about) : "",
      minutes: edit.minutes,
      servings: edit.servings,
      kcal: edit.kcal ?? "",
      cats: edit.cats,
      ingredients: edit.ingredients.map((i) => ({ amount: i.amount ?? "", unit: i.unit ?? "", name: tr(i.name) })),
      steps: edit.steps.map(tr),
    });
  } else {
    try {
      const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
      if (draft && typeof draft === "object") fill(draft);
    } catch {}
  }
  renumber("ingredients");
  renumber("steps");
  growAll();
  addEventListener("resize", growAll, { signal });

  // ---------- photo ----------
  const setPhoto = (file) => {
    if (photoURL) URL.revokeObjectURL(photoURL);
    photo = file && file.size ? file : null;
    photoURL = photo && !checkPhoto(photo) ? URL.createObjectURL(photo) : null;
    const shown = photoURL ?? old;
    photoImg.hidden = !shown;
    if (shown) photoImg.src = shown;
    else photoImg.removeAttribute("src");
    drop.classList.toggle("has-photo", Boolean(shown));
    photoRemove.hidden = !(photo || old);
    const err = checkPhoto(photo);
    const out = form.querySelector("#f-photo-error");
    out.hidden = !err;
    out.textContent = err ? message("photo", err) : "";
    if (err) photoInput.setAttribute("aria-invalid", "true");
    else photoInput.removeAttribute("aria-invalid");
    refresh();
  };
  photoInput.addEventListener("change", async () => {
    const file = photoInput.files[0];
    photoInput.value = ""; // choosing the same file again still counts
    if (!file) return;
    // a usable picture is cropped first; anything else goes straight to the checks, which say what is wrong
    const kept = PHOTO_TYPES.includes(file.type) ? await cropPhoto(file) : file;
    if (kept) setPhoto(kept);
  });
  photoRemove.addEventListener("click", () => {
    old = null;
    photoInput.value = "";
    setPhoto(null);
    photoInput.focus();
  });
  drop.addEventListener("dragenter", () => drop.classList.add("is-over"));
  for (const name of ["dragleave", "drop"]) drop.addEventListener(name, () => drop.classList.remove("is-over"));

  // ---------- typing, rows ----------
  form.addEventListener("input", (e) => {
    if (e.target === photoInput) return;
    if (e.target.matches(".row__text")) grow(e.target);
    saveDraft();
    refresh();
    if (tried) showErrors(check());
  });
  form.addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]");
    if (add) {
      const kind = add.dataset.add;
      const max = LIMITS[kind][1];
      if (rows(kind).length < max) addRow(kind, undefined, true);
      return;
    }
    const remove = e.target.closest("[data-remove]");
    if (remove) {
      const row = remove.closest("[data-row]");
      const kind = row.parentElement.dataset.rows;
      const next = row.nextElementSibling ?? row.previousElementSibling;
      row.remove();
      renumber(kind);
      next?.querySelector("input, textarea")?.focus();
      saveDraft();
      refresh();
      if (tried) showErrors(check());
    }
  });
  // Enter in the last ingredient name adds a new row instead of sending the form
  lists.ingredients.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !e.target.matches('[name="ingredient"]')) return;
    e.preventDefault();
    if (e.target.closest("[data-row]") === lists.ingredients.lastElementChild && e.target.value.trim()) addRow("ingredients", undefined, true);
  });

  form.querySelector("[data-clear]")?.addEventListener("click", async () => {
    const ok = await confirmDialog({ title: t("clear.title"), text: t("clear.text"), confirm: t("form.clear"), danger: true, iconName: "refresh" });
    if (!ok) return;
    dropDraft();
    form.reset();
    fill({});
    setPhoto(null);
    tried = false;
    clearErrors();
    summary.hidden = true;
    field("title").focus();
  });

  // ---------- sending ----------
  const setBusy = (on) => {
    sending = on;
    submit.disabled = on;
    submit.setAttribute("aria-busy", String(on));
    submit.firstChild.textContent = submit.dataset[on ? "busy" : "label"];
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    tried = true;
    const errors = check();
    if (Object.keys(errors).length) {
      showErrors(errors);
      showSummary(t("form.fix").replace("{n}", Object.keys(errors).length), errors);
      summary.focus();
      return;
    }
    clearErrors();
    summary.hidden = true;
    setBusy(true);
    try {
      const data = collect();
      if (edit) {
        const { recipe } = await updateRecipe(edit.id, data, photo, { removePhoto: !old && Boolean(edit.photo) && !photo });
        await navigate(`/recipe/${recipe.id}`, { replace: true });
        return toast(t("edit.done"), { icon: "check" });
      }
      const known = await getRecipes().then((all) => all.filter((r) => mine.has(r.id)), () => null); // what you had before this one
      const { recipe } = await createRecipe(data, photo);
      mine.add(recipe.id);
      const won = known ? unlockedBy(known, recipe).length > 0 : false;
      dropDraft();
      const chosen = place();
      await navigate(`/recipe/${recipe.id}`);
      if (known) remember(account.user.id, achievementsOf({ recipes: [...known, recipe] }));
      if (won) await celebrate(unlockedBy(known, recipe));
      else toast(t("new.done"), { icon: "check" });
      if (chosen && (await (await import("../../components/promo-dialog.js")).openPromoDialog(recipe.id, chosen))) await navigate(`/recipe/${recipe.id}`, { replace: true });
    } catch (err) {
      setBusy(false);
      if (err.status === 401) return signIn(); // the session ended while the form was open
      if (err.code === "email_unverified") return showSummary(t("new.unverified")), summary.focus();
      if (err.fields) {
        showErrors(err.fields);
        showSummary(t("form.fix").replace("{n}", Object.keys(err.fields).length), err.fields);
      } else {
        showSummary(t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`));
      }
      summary.focus();
    }
  });

  setPhoto(null); // draws the picture the recipe already has (also refreshes the preview)
  if (!edit && account.user && !account.user.verified) showSummary(t("new.unverified")); // said before the form is filled in, not after

  // adding a recipe needs an account: without one the sign-in window opens over the form; closing it goes home
  if (!edit && !account.user) signIn().then((ok) => ok || signal.aborted || navigate("/", { replace: true }));

  // leaving the page lets go of the photo preview (a draft still waiting to be kept is kept)
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    if (photoURL) URL.revokeObjectURL(photoURL);
  });
}
