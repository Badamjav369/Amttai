// Home page behavior: the category chips and the WebGL burger. The page is drawn by views/home.js; save buttons
// and cards are started by the shell.
import { initScrollers } from "../../components/category-card.js";
import { navigate } from "../../core/router.js";

export function init({ signal }) {
  initScrollers();

  // a category opens the Recipes page filtered by it (the search field submits there on its own)
  document.querySelector(".cat-row").addEventListener("click", (e) => {
    const chip = e.target.closest(".cat-chip");
    if (chip) navigate(chip.dataset.cat === "all" ? "/recipes" : `/recipes?cat=${chip.dataset.cat}`);
  });

  mountBurgerLater([...document.querySelectorAll(".stage")], signal);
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
