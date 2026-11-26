// Page: add a recipe (/recipe/new). A plain form in five short parts, and beside it the card exactly as it will
// look on the site plus a ✓/× list of what is still missing — so nobody has to remember the rules.
// Behavior (draft kept while you type, checks, sending with the photo) is in features/recipe-new/recipe-new.js.
import { SITE } from "../core/site.js";
import { t } from "../core/i18n.js";
import { html } from "../core/html.js";
import { myName } from "../core/me.js";
import { UNITS, COSTS, LIMITS } from "../core/recipe-rules.js";
import { RECIPE_CATEGORIES } from "../data/categories.js";
import { icon } from "../components/icons.js";
import { art } from "../components/art.js";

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
  <textarea class="input row__text" name="step" rows="2" maxlength="${LIMITS.step[1]}" placeholder="${t("form.stepPlaceholder")}" aria-label="${t("form.step")} ${n}">${value}</textarea>
  <button class="icon-btn row__remove" type="button" data-remove aria-label="${t("form.remove")} ${n}">${icon("close")}</button>
  <p class="field__error row__error" hidden></p>
</li>`;

const number = (name, min, max, placeholder = "") =>
  html`<input class="input" id="f-${name}" name="${name}" type="number" inputmode="numeric" min="${min}" max="${max}" step="1" placeholder="${placeholder}" aria-describedby="f-${name}-error">`;

export async function view() {
  return {
    title: `${t("new.title")} — ${SITE.name}`,
    description: t("new.desc"),
    html: html`
<div class="compose">
  <div class="page-head">
    <h1 class="page-head__title">${t("new.title")}</h1>
    <p class="page-head__meta" data-draft-note hidden>${icon("check")}${t("new.draftSaved")}</p>
  </div>

  <div class="compose__layout">
    <form class="compose__form" novalidate>
      <div class="form-alert" data-summary role="alert" tabindex="-1" hidden>
        <p class="form-alert__title">${icon("alert")}<span data-summary-title></span></p>
        <ul class="form-alert__list"></ul>
      </div>

      <fieldset class="panel">
        <legend class="panel__title">${t("new.part.basics")}</legend>
        ${field({ name: "title", label: t("form.title"), control: html`<input class="input input--lg" id="f-title" name="title" autocomplete="off" maxlength="${LIMITS.title[1]}" placeholder="${t("form.titlePlaceholder")}" aria-describedby="f-title-error" required>` })}
        <div class="field" data-field="photo">
          <span class="field__label" id="f-photo-label">${t("form.photo")} <span class="field__hint">${t("form.optional")} · JPG, PNG, WebP · ≤ 5 MB</span></span>
          <label class="dropzone" data-tone="peach">
            <input class="dropzone__input" id="f-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-labelledby="f-photo-label" aria-describedby="f-photo-error">
            <span class="dropzone__empty">
              <span class="tile orb" aria-hidden="true">${icon("image")}</span>
              <span><b>${t("form.photoPick")}</b><br><span class="field__hint">${t("form.photoDrop")}</span></span>
            </span>
            <img class="dropzone__preview" alt="" hidden>
          </label>
          <button class="btn btn--soft btn--small dropzone__remove" type="button" data-photo-remove hidden>${icon("trash")}${t("form.photoRemove")}</button>
          <p class="field__error" id="f-photo-error" hidden></p>
        </div>
        ${field({ name: "author", label: t("form.author"), hint: t("form.optional"), control: html`<input class="input" id="f-author" name="author" autocomplete="nickname" maxlength="${LIMITS.author[1]}" value="${myName.get()}" placeholder="${t("form.authorPlaceholder")}" aria-describedby="f-author-error">` })}
      </fieldset>

      <fieldset class="panel">
        <legend class="panel__title">${t("new.part.facts")}</legend>
        <div class="field-grid">
          ${field({ name: "minutes", label: t("fact.time"), hint: t("unit.min"), control: number("minutes", ...LIMITS.minutes, "20") })}
          ${field({ name: "servings", label: t("fact.servings"), hint: t("unit.people"), control: number("servings", ...LIMITS.servings, "2") })}
          ${field({ name: "kcal", label: t("fact.kcal"), hint: t("form.optional"), control: number("kcal", ...LIMITS.kcal, "350") })}
        </div>
        <div class="field" data-field="cost" role="radiogroup" aria-labelledby="f-cost-label" aria-describedby="f-cost-error">
          <span class="field__label" id="f-cost-label">${t("cost.label")}</span>
          <div class="pick-row">
            ${COSTS.map((c) => html`<label class="pick"><input class="pick__input" type="radio" name="cost" value="${c}"><span class="pick__face">${t(`cost.${c}`)}</span></label>`)}
          </div>
          <p class="field__error" id="f-cost-error" hidden></p>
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
        <button class="btn btn--soft btn--small" type="button" data-add="ingredients">${icon("plus")}${t("form.addIngredient")}</button>
      </fieldset>

      <fieldset class="panel" data-field="steps" aria-describedby="f-steps-error">
        <legend class="panel__title">${t("recipe.steps")}</legend>
        <ol class="rows" data-rows="steps">${[1, 2].map((n) => stepRow(n))}</ol>
        <p class="field__error" id="f-steps-error" hidden></p>
        <button class="btn btn--soft btn--small" type="button" data-add="steps">${icon("plus")}${t("form.addStep")}</button>
      </fieldset>

      <div class="compose__submit">
        <button class="btn btn--accent btn--lg" type="submit" data-submit>${t("form.publish")}${icon("arrow")}</button>
        <button class="btn btn--soft" type="button" data-clear>${t("form.clear")}</button>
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
