// Add-recipe behavior.
//   · what you type is kept as a draft in this browser (not the photo), so a reload or a closed tab loses nothing
//   · the card preview and the ✓/× list follow every key press
//   · on send, the same rules as the server (core/recipe-rules.js) mark every field that needs fixing, with a
//     list at the top that links to each; after that first try the marks update as you fix them
//   · while sending, the button is busy and cannot be pressed twice; server answers are shown the same way
import { t } from "../../core/i18n.js";
import { html } from "../../core/html.js";
import { validateRecipe, checkPhoto, LIMITS } from "../../core/recipe-rules.js";
import { toneOf } from "../../data/categories.js";
import { createRecipe } from "../../core/api.js";
import { mine, myName } from "../../core/me.js";
import { icon } from "../../components/icons.js";
import { recipeCard } from "../../components/recipe-card.js";
import { flashNext } from "../../components/toast.js";
import { confirmDialog } from "../../components/dialog.js";
import { ingredientRow, stepRow } from "../../views/recipe-new.js";

const DRAFT_KEY = "draft";
const LIMIT_OF = { title: "title", author: "author", minutes: "minutes", servings: "servings", kcal: "kcal", cats: "cats", ingredients: "ingredients", steps: "steps" };

export function init() {
  const form = document.querySelector(".compose__form");
  const lists = { ingredients: form.querySelector('[data-rows="ingredients"]'), steps: form.querySelector('[data-rows="steps"]') };
  const summary = form.querySelector("[data-summary]");
  const submit = form.querySelector("[data-submit]");
  const preview = document.querySelector("[data-preview]");
  const ready = document.querySelector("[data-ready]");
  const draftNote = document.querySelector("[data-draft-note]");
  const drop = form.querySelector(".dropzone");
  const photoInput = form.querySelector("#f-photo");
  const photoImg = form.querySelector(".dropzone__preview");
  const photoRemove = form.querySelector("[data-photo-remove]");
  // form.elements, not form.title: a <form> already has a "title" property of its own
  const field = (name) => form.elements.namedItem(name);
  let photo = null;
  let photoURL = null;
  let tried = false;
  let sending = false;

  // ---------- reading the form ----------
  const rows = (kind) => [...lists[kind].querySelectorAll("[data-row]")];
  const collect = () => ({
    title: field("title").value,
    author: field("author").value,
    minutes: field("minutes").value,
    servings: field("servings").value,
    kcal: field("kcal").value,
    cost: form.querySelector('[name="cost"]:checked')?.value ?? "",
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
  const addRow = (kind, value, focus = false) => {
    const n = rows(kind).length + 1;
    lists[kind].insertAdjacentHTML("beforeend", String(kind === "ingredients" ? ingredientRow(n, value) : stepRow(n, value)));
    renumber(kind);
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
      const target = i != null ? `f-${base}-${i}` : base === "cats" || base === "cost" ? `f-${base}-error` : `f-${base}`;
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
        cost: d.cost || "cheap",
        cats,
        rating: null,
        photo: photoURL,
      };
      preview.innerHTML = recipeCard(fake, { lazy: false });
      const ings = d.ingredients.filter((i) => i.name.trim()).length;
      const steps = d.steps.filter((s) => s.trim()).length;
      const items = [
        [Boolean(d.title.trim()), t("label.title"), d.title.trim() || "—"],
        [photo ? true : null, t("label.photo"), photo ? t("ready.yes") : t("form.optional")],
        [Boolean(d.minutes), t("label.minutes"), d.minutes ? `${d.minutes} ${t("unit.min")}` : "—"],
        [Boolean(d.servings), t("label.servings"), d.servings ? `${d.servings} ${t("unit.people")}` : "—"],
        [Boolean(d.cost), t("label.cost"), d.cost ? t(`cost.${d.cost}`) : "—"],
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
    draftTimer = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(collect()));
        draftNote.hidden = false;
      } catch {}
    }, 400);
  };
  const dropDraft = () => {
    clearTimeout(draftTimer);
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    draftNote.hidden = true;
  };
  const fill = (d) => {
    for (const name of ["title", "author", "minutes", "servings", "kcal"]) if (d[name] != null) field(name).value = d[name];
    for (const r of form.querySelectorAll('[name="cost"]')) r.checked = r.value === d.cost;
    for (const c of form.querySelectorAll('[name="cats"]')) c.checked = (d.cats ?? []).includes(c.value);
    for (const kind of ["ingredients", "steps"]) {
      const list = (d[kind] ?? []).filter((v) => (kind === "steps" ? String(v).trim() : v?.name?.trim() || v?.amount));
      lists[kind].innerHTML = "";
      const start = kind === "ingredients" ? 3 : 2;
      for (let i = 0; i < Math.max(list.length, start); i++) addRow(kind, list[i]);
    }
  };
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (draft && typeof draft === "object") {
      fill(draft);
      draftNote.hidden = false;
    }
  } catch {}
  renumber("ingredients");
  renumber("steps");

  // ---------- photo ----------
  const setPhoto = (file) => {
    if (photoURL) URL.revokeObjectURL(photoURL);
    photo = file && file.size ? file : null;
    photoURL = photo && !checkPhoto(photo) ? URL.createObjectURL(photo) : null;
    photoImg.hidden = !photoURL;
    if (photoURL) photoImg.src = photoURL;
    else photoImg.removeAttribute("src");
    drop.classList.toggle("has-photo", Boolean(photoURL));
    photoRemove.hidden = !photo;
    const err = checkPhoto(photo);
    const out = form.querySelector("#f-photo-error");
    out.hidden = !err;
    out.textContent = err ? message("photo", err) : "";
    if (err) photoInput.setAttribute("aria-invalid", "true");
    else photoInput.removeAttribute("aria-invalid");
    refresh();
  };
  photoInput.addEventListener("change", () => setPhoto(photoInput.files[0]));
  photoRemove.addEventListener("click", () => {
    photoInput.value = "";
    setPhoto(null);
    photoInput.focus();
  });
  drop.addEventListener("dragenter", () => drop.classList.add("is-over"));
  for (const name of ["dragleave", "drop"]) drop.addEventListener(name, () => drop.classList.remove("is-over"));

  // ---------- typing, rows ----------
  form.addEventListener("input", (e) => {
    if (e.target === photoInput) return;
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

  form.querySelector("[data-clear]").addEventListener("click", async () => {
    const ok = await confirmDialog({ title: t("clear.title"), text: t("clear.text"), confirm: t("form.clear"), danger: true, iconName: "refresh" });
    if (!ok) return;
    dropDraft();
    form.reset();
    field("author").value = myName.get();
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
    submit.firstChild.textContent = t(on ? "form.publishing" : "form.publish");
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
      const { recipe, ownerToken } = await createRecipe(data, photo);
      mine.add(recipe.id, ownerToken);
      if (data.author.trim()) myName.set(data.author);
      dropDraft();
      flashNext(t("new.done"), "check");
      location.assign(`/recipe/${recipe.id}`);
    } catch (err) {
      setBusy(false);
      if (err.fields) {
        showErrors(err.fields);
        showSummary(t("form.fix").replace("{n}", Object.keys(err.fields).length), err.fields);
      } else {
        showSummary(t(`problem.${["network", "timeout"].includes(err.code) ? err.code : "server"}`));
      }
      summary.focus();
    }
  });

  refresh();
}
