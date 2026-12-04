// Add-recipe behavior (and the same form for changing one of your recipes: it starts filled in, keeps no draft, and
// the picture it already has stays until you take it away or choose another).
//   · what you type is kept as a draft in this browser (not the photo), so a reload or a closed tab loses nothing (silently)
//   · a chosen photo is cropped in a small window first; only the cropped picture is kept and sent
//   · ingredients and steps can have subtitles ("Filling", "Dipping sauce"): a subtitle row heads the rows below it;
//     it is sent as { heading } in its place in the list, and step numbers start again at 1 under each one.
//     A subtitle can be moved: dragged by its handle, with its ↑/↓ buttons, or Alt+↑/↓ while typing in it.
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
import { ingredientRow, stepRow, sectionRow } from "../../views/recipe-new.js";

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
  const isSection = (row) => row.hasAttribute("data-section");
  const items = (kind) => rows(kind).filter((r) => !isSection(r));
  const sectionValue = (r) => ({ heading: r.querySelector('[name="section"]').value });
  const place = () => form.elements.plan?.value || ""; // "", "vip" or "spotlight" (only when adding)
  const collect = () => ({
    title: field("title").value,
    about: field("about").value,
    minutes: field("minutes").value,
    servings: field("servings").value,
    kcal: field("kcal").value,
    cats: [...form.querySelectorAll('[name="cats"]:checked')].map((c) => c.value),
    ingredients: rows("ingredients").map((r) => (isSection(r) ? sectionValue(r) : { amount: r.querySelector('[name="amount"]').value, unit: r.querySelector('[name="unit"]').value, name: r.querySelector('[name="ingredient"]').value })),
    steps: rows("steps").map((r) => (isSection(r) ? sectionValue(r) : r.querySelector('[name="step"]').value)),
  });

  // rows are numbered 1…n, starting again under each subtitle (the way the recipe page shows them); their ids let
  // the error list link straight to them. The last row that is not a subtitle cannot be removed.
  const renumber = (kind) => {
    let n = 0;
    const only = items(kind).length === 1;
    rows(kind).forEach((row, i) => {
      row.querySelector("input, textarea").id = `f-${kind}-${i}`;
      if (isSection(row)) {
        const [up, down] = row.querySelectorAll("[data-move]");
        up.disabled = !row.previousElementSibling;
        down.disabled = !row.nextElementSibling;
        return void (n = 0);
      }
      n += 1;
      row.dataset.n = n;
      const num = row.querySelector(".row__num");
      if (num) num.textContent = n;
      for (const el of row.querySelectorAll("[aria-label]")) el.setAttribute("aria-label", el.getAttribute("aria-label").replace(/\d+$/, n));
      row.querySelector("[data-remove]").disabled = only;
    });
  };
  // a step box is one line until the text needs more
  const grow = (el) => {
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  };
  const growAll = () => lists.steps.querySelectorAll(".row__text").forEach(grow);
  // a new row at the end, or right after `after`
  const addRow = (kind, value, focus = false, after = null) => {
    const markup = String(kind === "ingredients" ? ingredientRow(1, value) : stepRow(1, value));
    if (after) after.insertAdjacentHTML("afterend", markup);
    else lists[kind].insertAdjacentHTML("beforeend", markup);
    const row = after ? after.nextElementSibling : lists[kind].lastElementChild;
    renumber(kind);
    if (kind === "steps") grow(row.querySelector("textarea"));
    if (focus) row.querySelector("input, textarea").focus();
    return row;
  };
  // A subtitle. The first one goes on top, so what is already written falls under it; later ones go at the end with
  // an empty row under them, ready to type into.
  const addSection = (kind, value = "", { focus = false, top = false } = {}) => {
    if (top) lists[kind].insertAdjacentHTML("afterbegin", String(sectionRow(kind, value)));
    else lists[kind].insertAdjacentHTML("beforeend", String(sectionRow(kind, value)));
    const row = top ? lists[kind].firstElementChild : lists[kind].lastElementChild;
    renumber(kind);
    if (focus) row.querySelector("input").focus();
    return row;
  };

  // ---------- errors ----------
  const message = (key, code) => {
    const base = key.split(".")[0];
    const row = key.includes(".") ? rows(base)[Number(key.split(".")[1])] : null;
    if (row && isSection(row) && code === "too_many") return t("err.sections").replace("{max}", LIMITS.sections);
    const limit = LIMITS[row ? (isSection(row) ? "section" : base === "steps" ? "step" : "ingredientName") : LIMIT_OF[base]] ?? [];
    if (code === "photo_type" || code === "photo_size") return t(`err.${code}`);
    if (code === "invalid" && base === "ingredients") return t("err.amount");
    return t(`err.${code}`).replace("{min}", limit[0]).replace("{max}", limit[1]);
  };
  const label = (key) => {
    const [base, i] = key.split(".");
    if (i != null) {
      const row = rows(base)[Number(i)];
      if (!row || isSection(row)) return t("form.section");
      // "Step 2 (Dipping sauce)": the number shown on the row, and its subtitle when it has one
      let head = row.previousElementSibling;
      while (head && !isSection(head)) head = head.previousElementSibling;
      const under = head?.querySelector('[name="section"]').value.trim();
      return `${t(base === "steps" ? "form.step" : "form.ingredient")} ${row.dataset.n}${under ? ` (${under})` : ""}`;
    }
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
        ingredientCount: d.ingredients.filter((i) => i.name?.trim()).length,
        cats,
        rating: null,
        promo: place() || null,
        photo: photoURL ?? old,
      };
      preview.innerHTML = recipeCard(fake, { lazy: false });
      const ings = d.ingredients.filter((i) => i.name?.trim()).length;
      const steps = d.steps.filter((s) => typeof s === "string" && s.trim()).length;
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
      const heading = (v) => v != null && typeof v === "object" && "heading" in v;
      const list = (d[kind] ?? []).filter((v) => (heading(v) ? String(v.heading ?? "").trim() : kind === "steps" ? String(v).trim() : v?.name?.trim() || v?.amount));
      lists[kind].innerHTML = "";
      for (const v of list) heading(v) ? addSection(kind, v.heading) : addRow(kind, v);
      // at least 3 ingredient rows and 2 step rows to type into
      const start = kind === "ingredients" ? 3 : 2;
      for (let i = items(kind).length; i < start; i++) addRow(kind);
    }
  };
  if (edit) {
    // in the language on screen (the other side is a translation; saving translates again — backend/translate.js)
    // the rows back in the form's shape: a { heading } before the first row of every subtitle
    const withHeadings = (list, row) => {
      let was = null;
      return list.flatMap((x) => {
        const now = x.section ? tr(x.section) : null;
        const out = now !== was ? [{ heading: now ?? "" }, row(x)] : [row(x)];
        was = now;
        return out;
      });
    };
    fill({
      title: tr(edit.title),
      about: edit.about ? tr(edit.about) : "",
      minutes: edit.minutes,
      servings: edit.servings,
      kcal: edit.kcal ?? "",
      cats: edit.cats,
      ingredients: withHeadings(edit.ingredients, (i) => ({ amount: i.amount ?? "", unit: i.unit ?? "", name: tr(i.name) })),
      steps: withHeadings(edit.steps, tr),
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

  // ---------- moving a subtitle ----------
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  // after any move: numbers, the draft, the preview and (after a first try) the error marks follow
  const moved = (kind, row) => {
    renumber(kind);
    saveDraft();
    refresh();
    if (tried) showErrors(check());
    if (!reduce.matches) {
      row.classList.remove("is-moved");
      void row.offsetWidth; // restart the flash
      row.classList.add("is-moved");
    }
  };
  // one row up (-1) or down (1), past whatever is there; false at either end
  const move = (row, dir) => {
    const other = dir < 0 ? row.previousElementSibling : row.nextElementSibling;
    if (!other) return false;
    if (dir < 0) other.before(row);
    else other.after(row);
    moved(row.parentElement.dataset.rows, row);
    return true;
  };
  form.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-move]");
    if (!btn) return;
    const row = btn.closest("[data-row]");
    move(row, Number(btn.dataset.move));
    // moving a node out of the page takes its focus away: give it back (to the other arrow at the end of the list)
    (btn.disabled ? row.querySelector(`[data-move]:not([data-move="${btn.dataset.move}"])`) : btn).focus();
  });
  form.addEventListener("keydown", (e) => {
    if (!e.altKey || !["ArrowUp", "ArrowDown"].includes(e.key) || !e.target.matches('[name="section"]')) return;
    e.preventDefault();
    const at = e.target.selectionStart;
    if (move(e.target.closest("[data-row]"), e.key === "ArrowUp" ? -1 : 1)) {
      e.target.focus();
      e.target.setSelectionRange(at, at);
    }
  });
  // Dragging by the handle (mouse or finger). The row moves in the list as the pointer passes the middle of another
  // row; positions are read only while dragging. Near the top or bottom of the window the page scrolls along.
  form.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest("[data-grip]");
    if (!grip || e.button !== 0) return;
    e.preventDefault();
    const row = grip.closest("[data-row]");
    const list = row.parentElement;
    const start = [...list.children].indexOf(row);
    row.classList.add("is-dragging");
    // listened for on the window, not the handle: moving the row in the page would make the handle lose the pointer
    const id = e.pointerId;
    const onMove = (ev) => {
      if (ev.pointerId !== id) return;
      const y = ev.clientY;
      if (y < 70) scrollBy(0, -12);
      else if (y > innerHeight - 70) scrollBy(0, 12);
      const before = [...list.children].find((r) => r !== row && y < r.getBoundingClientRect().top + r.offsetHeight / 2) ?? null;
      if (before !== row.nextElementSibling) list.insertBefore(row, before);
    };
    const stop = new AbortController();
    const onEnd = (ev) => {
      if (ev.pointerId !== id) return;
      stop.abort();
      row.classList.remove("is-dragging");
      if ([...list.children].indexOf(row) !== start) moved(list.dataset.rows, row);
    };
    const opts = { signal: AbortSignal.any([stop.signal, signal]) }; // leaving the page ends it too
    addEventListener("pointermove", onMove, opts);
    addEventListener("pointerup", onEnd, opts);
    addEventListener("pointercancel", onEnd, opts);
  });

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
      if (items(kind).length < max) addRow(kind, undefined, true);
      return;
    }
    const addSub = e.target.closest("[data-add-section]");
    if (addSub) {
      const kind = addSub.dataset.addSection;
      if (rows(kind).filter(isSection).length >= LIMITS.sections) return toast(t("err.sections").replace("{max}", LIMITS.sections), { icon: "alert", muted: true });
      const first = !rows(kind).some(isSection);
      const written = items(kind).some((r) => [...r.querySelectorAll("input:not([type=hidden]), textarea")].some((el) => el.value.trim()));
      if (first && written) addSection(kind, "", { focus: true, top: true });
      else {
        const head = addSection(kind);
        addRow(kind, undefined, false, head);
        head.querySelector("input").focus();
      }
      saveDraft();
      refresh();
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
  // Enter in a subtitle goes to the row under it (a new one when there is none)
  for (const kind of ["ingredients", "steps"]) {
    lists[kind].addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || !e.target.matches('[name="section"]')) return;
      e.preventDefault();
      const head = e.target.closest("[data-row]");
      const next = head.nextElementSibling;
      if (next && !isSection(next)) next.querySelector("input, textarea").focus();
      else addRow(kind, undefined, true, head);
    });
  }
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
