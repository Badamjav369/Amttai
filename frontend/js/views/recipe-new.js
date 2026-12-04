// Page: add a recipe (/recipe/new), or change one of yours (/recipe/<id>/edit: the same form, filled in). A plain form in four short parts, and beside it the card exactly as it will
// look on the site plus a ✓/× list of what is still missing — so nobody has to remember the rules.
// Behavior (draft kept while you type, checks, sending with the photo) is in features/recipe-new/recipe-new.js.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { UNITS, LIMITS } from "../core/recipe-rules.js";
import { getRecipe } from "../core/api.js";
import { mine } from "../core/me.js";
import { RECIPE_CATEGORIES } from "../data/categories.js";
import { icon } from "../components/icons.js";
import { art } from "../components/art.js";
import { planOptions } from "../components/plan-options.js";

// one field: label, the control, then a line for its error (linked with aria-describedby)
const field = ({ name, label, hint = "", control, className = "" }) => html`
<div class="field ${className}" data-field="${name}">
  <label class="field__label" for="f-${name}">${label}${hint ? html` <span class="field__hint">${hint}</span>` : ""}</label>
  ${control}
  <p class="field__error" id="f-${name}-error" hidden></p>
</div>`;

export const ingredientRow = (n, v = {}) => html`
<li class="row" data-row>
  <input class="input row__amount" name="amount" inputmode="decimal" autocomplete="off" placeholder="${t("form.amount")}" aria-label="${t("form.amount")} ${n}" value="${v.amount ?? ""}">
  <select class="input row__unit" name="unit" aria-label="${t("form.unit")} ${n}">
    ${UNITS.map((u) => html`<option value="${u}"${u === (v.unit ?? "") ? html` selected` : ""}>${u ? t(`unit.${u}`) : "—"}</option>`)}
  </select>
  <input class="input row__name" name="ingredient" autocomplete="off" maxlength="${LIMITS.ingredientName[1]}" placeholder="${t("form.ingredientName")}" aria-label="${t("form.ingredientName")} ${n}" value="${v.name ?? ""}">
  <button class="icon-btn row__remove" type="button" data-remove aria-label="${t("form.remove")} ${n}">${icon("close")}</button>
  <p class="field__error row__error" hidden></p>
</li>`;

export const stepRow = (n, value = "") => html`
<li class="row row--step" data-row>
  <span class="row__num" aria-hidden="true">${n}</span>
  <textarea class="input row__text" name="step" rows="1" maxlength="${LIMITS.step[1]}" placeholder="${t("form.stepPlaceholder")}" aria-label="${t("form.step")} ${n}">${value}</textarea>
  <button class="icon-btn row__remove" type="button" data-remove aria-label="${t("form.remove")} ${n}">${icon("close")}</button>
  <p class="field__error row__error" hidden></p>
</li>`;

// a subtitle inside the ingredients or the steps ("Filling", "Dipping sauce"): the rows below it belong to it.
// It can be moved: dragged by its handle, with the arrow buttons, or Alt+↑/↓ while typing in it.
export const sectionRow = (kind, value = "") => html`
<li class="row row--section" data-row data-section>
  <span class="row__grip" data-grip aria-hidden="true" title="${t("form.drag")}">${icon("grip")}</span>
  <span class="row__field">
    <input class="input row__section" name="section" autocomplete="off" maxlength="${LIMITS.section[1]}" placeholder="${t(`form.sectionPlaceholder.${kind}`)}" aria-label="${t("form.section")}" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" value="${value}">
    <span class="row__moves">
      <button class="icon-btn row__move" type="button" data-move="-1" aria-label="${t("form.moveUp")}" title="${t("form.moveUp")}">${icon("chevronUp")}</button>
      <button class="icon-btn row__move" type="button" data-move="1" aria-label="${t("form.moveDown")}" title="${t("form.moveDown")}">${icon("chevronDown")}</button>
    </span>
  </span>
  <button class="icon-btn row__remove" type="button" data-remove aria-label="${t("form.removeSection")}">${icon("close")}</button>
  <p class="field__error row__error" hidden></p>
</li>`;

const number = (name, min, max, placeholder = "") =>
  html`<input class="input" id="f-${name}" name="${name}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" placeholder="${placeholder}" aria-describedby="f-${name}-error">`;

export async function view({ id } = {}) {
  // editing: only your own recipe (anyone else, or a recipe that is gone, is a "not found" page)
  if (id && !mine.has(id)) throw Object.assign(new Error("not yours"), { status: 404 });
  const edit = id ? await getRecipe(id) : null;
  const heading = t(edit ? "edit.title" : "new.title");
  return {
    title: `${heading} — ${SITE.name}`,
    description: t("new.desc"),
    data: { edit },
    html: html`
<div class="compose">
  <div class="page-head">
    <button class="icon-btn" type="button" data-back="${edit ? `/recipe/${id}` : "/recipes"}" aria-label="${t("action.back")}" title="${t("action.back")}">${icon("chevronLeft")}</button>
    <h1 class="page-head__title">${heading}</h1>
  </div>

  <div class="compose__layout">
    <form class="compose__form" novalidate>
      <div class="form-alert" data-summary role="alert" tabindex="-1" hidden>
        <p class="form-alert__title">${icon("alert")}<span data-summary-title></span></p>
        <ul class="form-alert__list"></ul>
      </div>

      <fieldset class="panel">
        <legend class="panel__title">${t("new.part.basics")}</legend>
        <div class="basics">
          <div class="basics__main">
            ${field({ name: "title", label: t("form.title"), control: html`<input class="input input--lg" id="f-title" name="title" autocomplete="off" maxlength="${LIMITS.title[1]}" placeholder="${t("form.titlePlaceholder")}" aria-describedby="f-title-error" required>` })}
            ${field({ name: "about", label: t("form.about"), hint: t("form.optional"), control: html`<textarea class="input" id="f-about" name="about" rows="2" maxlength="${LIMITS.about[1]}" placeholder="${t("form.aboutPlaceholder")}" aria-describedby="f-about-error"></textarea>` })}
            <div class="field-grid">
              ${field({ name: "minutes", label: t("fact.time"), hint: t("unit.min"), control: number("minutes", ...LIMITS.minutes, "20") })}
              ${field({ name: "servings", label: t("fact.servings"), hint: t("unit.people"), control: number("servings", ...LIMITS.servings, "2") })}
              ${field({ name: "kcal", label: t("fact.kcal"), hint: t("form.optional"), control: number("kcal", ...LIMITS.kcal, "350") })}
            </div>
          </div>
          <div class="field basics__photo" data-field="photo">
            <span class="field__label" id="f-photo-label">${t("form.photo")} <span class="field__hint">${t("form.optional")}</span></span>
            <div class="photo-pick">
              <label class="dropzone" data-tone="peach">
                <input class="dropzone__input" id="f-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-labelledby="f-photo-label" aria-describedby="f-photo-error">
                <span class="dropzone__empty">
                  <span class="tile orb" aria-hidden="true">${icon("image")}</span>
                  <span><b>${t("form.photoPick")}</b><br><span class="field__hint">${t("form.photoDrop")}</span></span>
                </span>
                <img class="dropzone__preview" alt="" hidden>
              </label>
              <button class="icon-btn" type="button" data-photo-remove hidden aria-label="${t("form.photoRemove")}" title="${t("form.photoRemove")}">${icon("trash")}</button>
            </div>
            <p class="field__error" id="f-photo-error" hidden></p>
          </div>
        </div>
      </fieldset>

      <fieldset class="panel" data-field="cats" aria-describedby="f-cats-error">
        <legend class="panel__title">${t("new.part.cats")} <span class="field__hint">${t("form.catsHint")}</span></legend>
        <div class="pick-grid">
          ${RECIPE_CATEGORIES.map(
            (c) => html`<label class="pick pick--cat"><input class="pick__input" type="checkbox" name="cats" value="${c.id}"><span class="pick__face"><span class="tile orb" data-tone="${c.tone}" aria-hidden="true">${art(c.art)}</span>${t(`filter.${c.id}`)}</span></label>`,
          )}
        </div>
        <p class="field__error" id="f-cats-error" hidden></p>
      </fieldset>

      <fieldset class="panel" data-field="ingredients" aria-describedby="f-ingredients-error">
        <legend class="panel__title">${t("recipe.ingredients")}</legend>
        <ol class="rows" data-rows="ingredients">${[1, 2, 3].map((n) => ingredientRow(n))}</ol>
        <p class="field__error" id="f-ingredients-error" hidden></p>
        <div class="rows__add">
          <button class="btn btn--soft btn--small" type="button" data-add="ingredients">${icon("plus")}${t("form.addIngredient")}</button>
          <button class="btn btn--ghost btn--small" type="button" data-add-section="ingredients">${icon("subtitle")}${t("form.addSection")}</button>
        </div>
      </fieldset>

      <fieldset class="panel" data-field="steps" aria-describedby="f-steps-error">
        <legend class="panel__title">${t("recipe.steps")}</legend>
        <ol class="rows" data-rows="steps">${[1, 2].map((n) => stepRow(n))}</ol>
        <p class="field__error" id="f-steps-error" hidden></p>
        <div class="rows__add">
          <button class="btn btn--soft btn--small" type="button" data-add="steps">${icon("plus")}${t("form.addStep")}</button>
          <button class="btn btn--ghost btn--small" type="button" data-add-section="steps">${icon("subtitle")}${t("form.addSection")}</button>
        </div>
      </fieldset>

      ${edit
        ? ""
        : html`<fieldset class="panel">
        <legend class="panel__title">${t("new.part.place")}</legend>
        ${planOptions({ free: true })}
      </fieldset>`}

      <div class="compose__submit">
        <button class="btn btn--accent btn--lg" type="submit" data-submit data-label="${t(edit ? "edit.save" : "form.publish")}" data-busy="${t(edit ? "edit.saving" : "form.publishing")}">${t(edit ? "edit.save" : "form.publish")}${icon("arrow")}</button>
        ${edit ? html`<a class="btn btn--soft" href="/recipe/${id}">${t("action.cancel")}</a>` : html`<button class="btn btn--soft" type="button" data-clear>${t("form.clear")}</button>`}
      </div>
    </form>

    <aside class="compose__side" aria-labelledby="preview-title">
      <h2 class="compose__side-title" id="preview-title">${t("new.preview")}</h2>
      <div class="compose__preview" data-preview inert></div>
      <ul class="readiness" data-ready aria-label="${t("new.ready")}"></ul>
    </aside>
  </div>
</div>`,
  };
}
