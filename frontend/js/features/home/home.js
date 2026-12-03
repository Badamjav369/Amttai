// Home page behavior: the banner's numbers counting up, the category chips, today's pick (pick again, by meal), Follow
// on the best cooks, and the WebGL burger. The page is drawn by views/home.js; save buttons and cards are started by the shell.
import { navigate } from "../../core/router.js";
import { tagsOf } from "../../data/categories.js";
import { pickCard } from "../../views/home.js";
import { wireFollow } from "../../components/follow-button.js";

export function init({ data, signal }) {
  countUp(signal);
  initPick(data.recipes);
  for (const button of document.querySelectorAll(".cooks [data-follow]")) wireFollow(button, button.dataset.follow, signal);

  // a category opens the Recipes page filtered by it (the search field submits there on its own)
  document.querySelector(".cat-row").addEventListener("click", (e) => {
    const chip = e.target.closest(".cat-chip");
    if (chip) navigate(chip.dataset.cat === "all" ? "/recipes" : `/recipes?cat=${chip.dataset.cat}`);
  });

  mountBurgerLater([...document.querySelectorAll(".stage")], signal);
}

// the banner's numbers run up from 0 (not with reduced motion)
function countUp(signal) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cells = [...document.querySelectorAll(".hero__stats [data-count]")];
  const start = performance.now();
  const step = (now) => {
    if (signal.aborted) return;
    const p = Math.min(1, (now - start) / 1300);
    const ease = 1 - (1 - p) ** 3;
    for (const el of cells) el.textContent = Math.round(Number(el.dataset.count) * ease).toLocaleString("en").replace(/,/g, "\u202f");
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// The burger is the heaviest part of the page, so it is loaded late: on the first touch, or 3.5 s after load.
// Leaving the page stops the waiting, and takes the burger down (its animation and listeners) if it is already up.
function mountBurgerLater(stages, signal) {
  let started = false;
  const burgers = [];
  const events = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"];
  const start = async () => {
    if (started || signal.aborted) return;
    started = true;
    for (const name of events) removeEventListener(name, start);
    try {
      const { mountBurger } = await import("./burger-gl.js");
      if (signal.aborted) return;
      for (const stage of stages) burgers.push(mountBurger(stage));
    } catch (err) {
      console.warn("burger:", err); // the drawn burger stays
    }
  };
  for (const name of events) addEventListener(name, start, { passive: true });
  const timer = setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(start, { timeout: 1500 }) : start()), 3500);
  signal.addEventListener("abort", () => {
    clearTimeout(timer);
    for (const name of events) removeEventListener(name, start);
    for (const b of burgers) b?.destroy();
  });
}

// Today's pick: "Another one" rolls a few photos past (a slot machine, quick) and stops on a recipe not shown just now;
// a meal chip picks within that meal. Only recipes with a photo.
function initPick(recipes) {
  const box = document.querySelector("[data-suggest]");
  if (!box) return;
  const stage = box.querySelector("[data-suggest-stage]");
  const again = box.querySelector("[data-suggest-again]");
  const chips = [...box.querySelectorAll("[data-meal]")];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let meal = "all";
  let rolling = false;
  const pool = () => recipes.filter((r) => r.photo && (meal === "all" || tagsOf(r).includes(meal)));
  const shownId = () => stage.querySelector("[data-id]")?.dataset.id;
  const any = (list) => list[Math.floor(Math.random() * list.length)];

  const roll = async () => {
    if (rolling) return;
    const list = pool();
    const next = any(list.filter((r) => r.id !== shownId()).length ? list.filter((r) => r.id !== shownId()) : list);
    if (!next) return (stage.innerHTML = "");
    rolling = true;
    again.disabled = true;
    if (!still && list.length > 1) {
      stage.classList.add("is-rolling");
      for (let i = 0; i < 7; i++) {
        stage.innerHTML = String(pickCard(any(list)));
        await new Promise((ok) => setTimeout(ok, 55 + i * 14));
      }
      stage.classList.remove("is-rolling");
    }
    stage.innerHTML = String(pickCard(next));
    stage.classList.remove("is-landed");
    void stage.offsetWidth; // start the landing again
    stage.classList.add("is-landed");
    rolling = false;
    again.disabled = false;
  };

  again.addEventListener("click", roll);
  box.querySelector(".suggest__meals").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-meal]");
    if (!chip || chip.dataset.meal === meal) return;
    meal = chip.dataset.meal;
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
    roll();
  });
}
